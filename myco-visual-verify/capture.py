"""Capture declared DOM readings from trusted offline project pages."""
import hashlib
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile


def require(condition, message):
    if not condition:
        raise ValueError(message)


def fields(value, names):
    require(isinstance(value, dict) and value.keys() == set(names), f"Expected fields {names}")


def unique(items, description, limit):
    require(isinstance(items, list) and 0 < len(items) <= limit, f"Invalid {description} count")
    keys = [item["id"] if isinstance(item, dict) else item for item in items]
    require(all(isinstance(key, str) and 0 < len(key) <= 128 for key in keys)
            and len(set(keys)) == len(keys), f"Invalid or duplicate {description}")


def relative(root, name):
    require(isinstance(name, str) and bool(re.fullmatch(r"[\w ./-]+", name)), "Expected a project-relative path")
    path = Path(name)
    require(not path.is_absolute() and name == path.as_posix() and ".." not in path.parts,
            "Expected a canonical project-relative path")
    result = root / path
    require(result.resolve() == result, "Expected a path without a symbolic link or junction")
    return result


def pairs(entries):
    result = dict(entries)
    require(len(entries) == len(result), "Duplicate JSON key")
    return result


def digest(path):
    require(path.stat().st_size <= 32 * 1024 * 1024, "Capture input exceeds 32 MiB")
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write(path, value):
    data = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as temporary:
        temporary.write(data)
    candidate = Path(temporary.name)
    try:
        candidate.replace(path)
    finally:
        candidate.unlink(missing_ok=True)


def capture(root, plan_name, output_name):
    plan_path = relative(root, plan_name)
    output = relative(root, output_name)
    receipt = relative(root, output_name + ".browser.json")
    require(output_name.startswith("work/") and output.suffix == ".json", "Expected a JSON output under work/")
    plan_digest = digest(plan_path)
    plan = json.loads(plan_path.read_text(encoding="utf-8-sig"), object_pairs_hook=pairs)
    fields(plan, ("schema", "channel", "inputs", "contexts", "cases"))
    require(type(plan["schema"]) is int and plan["schema"] == 1 and
            plan["channel"] in ("chromium", "msedge", "chrome"), "Unsupported plan schema or browser channel")
    inputs, contexts, cases = plan["inputs"], plan["contexts"], plan["cases"]
    unique(inputs, "inputs", 47)
    unique(contexts, "contexts", 16)
    unique(cases, "cases", 64)
    require(len(contexts) * len(cases) <= 128, "Capture exceeds 128 states")
    dimensions = set()
    for context in contexts:
        fields(context, ("id", "width", "height"))
        size = (context["width"], context["height"])
        require(all(type(x) is int and 1 <= x <= 4096 for x in size), "Invalid viewport size")
        require(size not in dimensions, "Duplicate viewport size")
        dimensions.add(size)
    paths = {name: relative(root, name) for name in inputs}
    urls = {path.as_uri() for path in paths.values()}
    require(plan_path not in paths.values() and output not in paths.values() and receipt not in paths.values()
            and plan_path not in (output, receipt), "Capture would overwrite an input")
    pins = [{"file": name, "sha256": digest(path)} for name, path in paths.items()]
    for case in cases:
        fields(case, ("id", "page", "actions", "fields"))
        require(case["page"] in paths and paths[case["page"]].suffix.lower() == ".html", "Expected a pinned HTML page")
        require(isinstance(case["actions"], list) and len(case["actions"]) <= 16, "Invalid action list")
        for action in case["actions"]:
            verbs = set(action) - {"selector"}
            require(len(verbs) == 1 and verbs <= {"click", "press", "select"} and "selector" in action,
                    "Expected selector and one click, press or select")
            require(isinstance(action["selector"], str) and action["selector"], "Expected an action selector")
            verb = next(iter(verbs))
            require(action[verb] is True if verb == "click" else isinstance(action[verb], str),
                    "Invalid action value")
        require(isinstance(case["fields"], dict) and 0 < len(case["fields"]) <= 32, "Invalid readings")
        for reading in case["fields"].values():
            read = reading.get("read") if isinstance(reading, dict) else None
            fields(reading, ("selector", "read", "attribute") if read == "attribute" else ("selector", "read"))
            require(isinstance(reading["selector"], str) and reading["selector"]
                    and read in ("text", "value", "checked", "attribute"), "Invalid reading")
            if read == "attribute":
                attribute = reading["attribute"]
                require(isinstance(attribute, str)
                        and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.:-]{0,127}", attribute),
                        "Invalid attribute name")

    from playwright.sync_api import sync_playwright

    observations, blocked, errors = [], set(), []
    methods = {"text": "inner_text", "value": "input_value", "checked": "is_checked"}

    def route_request(route):
        url = route.request.url
        if url in urls:
            route.continue_()
        else:
            blocked.add(url)
            route.abort()

    def inspect_request(request):
        if request.url not in urls:
            blocked.add(request.url)

    with sync_playwright() as playwright:
        channel = plan["channel"]
        browser = playwright.chromium.launch(**({"channel": channel} if channel != "chromium" else {}))
        version = browser.version
        for viewport in contexts:
            for case in cases:
                context = browser.new_context(viewport={key: viewport[key] for key in ("width", "height")},
                                              offline=True, service_workers="block")
                try:
                    context.route("**/*", route_request)
                    context.on("request", inspect_request)
                    page = context.new_page()
                    page.set_default_timeout(3000)
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    response = page.goto(paths[case["page"]].as_uri(), wait_until="load")
                    require(response is None or response.ok, "Page load failed")
                    require(page.url == paths[case["page"]].as_uri(), "Unexpected page navigation")
                    for action in case["actions"]:
                        element = page.locator(action["selector"])
                        if "click" in action:
                            element.click()
                        elif "press" in action:
                            element.press(action["press"])
                        else:
                            element.select_option(action["select"])
                    require(page.url.split("#", 1)[0] == paths[case["page"]].as_uri(), "Unexpected page navigation")
                    values = {}
                    for name, reading in case["fields"].items():
                        element = page.locator(reading["selector"])
                        element.wait_for(state="visible")
                        if reading["read"] == "attribute":
                            value = element.get_attribute(reading["attribute"])
                            require(value is not None, f"Missing attribute for reading {name}")
                        else:
                            value = getattr(element, methods[reading["read"]])()
                        values[name] = value
                    require(not blocked, f"Capture requested an unpinned resource: {sorted(blocked)[0] if blocked else ''}")
                    require(not errors, "Browser page error: " + (errors[0] if errors else ""))
                    observations.append({"context": viewport["id"], "id": case["id"], "values": values})
                finally:
                    context.close()
        browser.close()
    require(digest(plan_path) == plan_digest and
            all(digest(paths[row["file"]]) == row["sha256"] for row in pins), "Capture input changed during replay")
    write(output, {"schema": 1, "inputs": [{"file": plan_name, "sha256": plan_digest}, *pins],
                   "observations": observations})
    write(receipt, {"schema": 1, "channel": plan["channel"], "browserVersion": version,
                    "contexts": contexts, "planSha256": plan_digest, "captureSha256": digest(output)})
    print(f"Captured {len(observations)} offline states with {plan['channel']} {version}")


if __name__ == "__main__":
    try:
        capture(Path(sys.argv[1]).resolve(strict=True), *sys.argv[2:])
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(2)
