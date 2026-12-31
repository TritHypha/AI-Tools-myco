#!/usr/bin/env node
const args=process.argv.slice(2);
if(args[0]==='--help'||(!args.includes('--find')&&!args.includes('--at'))){
 console.log('myco-cache-search PROJECT --file path (--find literal | --at byte) [--bytes 1024] [--read | --json] [--fresh]');
 if(args[0]!=='--help')process.exitCode=2;
}else await import('./cli.mjs');
