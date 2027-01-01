"""Run with python -I -B myco-monitor/test_monitor.py."""
import hashlib,json,subprocess,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import monitor as m

class Monitor(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name).resolve()
        self.left=b'id,x\na,0\nb,2\nc,3\n'
        self.right=b'id,y\na,0\nb,3\nc,1\n'
        self.plan={'schema':1,'left':{'file':'a.csv','key':'id','sha256':m.sha(self.left)},
             'right':{'file':'b.csv','key':'id','sha256':m.sha(self.right)},'rows':3,
             'checks':[{'left':'x','right':'y','expected':{'count':2,'first':2,'signed':-1,'absolute':3,'maximum':2}}]}
        (self.root/'a.csv').write_bytes(self.left)
        (self.root/'b.csv').write_bytes(self.right)
        (self.root/'plan.json').write_text(json.dumps(self.plan))
    def tick(self):
        return m.sample(self.root,'plan.json')
    def test_recovery(self):
        self.assertEqual(self.tick()['state'],'pass')
        (self.root/'a.csv').write_bytes(self.left.replace(b'b,2',b'b,1'))
        self.assertEqual(self.tick()['state'],'review')
        (self.root/'a.csv').write_bytes(self.left)
        r=self.tick()
        self.assertEqual(r['state'],'pass')
        self.assertEqual(r['recoveries'],1)
        self.assertEqual(r['lastFailure']['state'],'review')
    def test_contract(self):
        for data in (b'id,x\na,0\na,2\nc,3\n',self.left.replace(b'a,0',b'a,-1'),self.left.replace(b'a,0',b'a,4294967296'),self.left.replace(b'a,0',b'a,1.0'),self.left.replace(b'a,0',b'd,0'),self.left.replace(b'id,x',b'x,x')):
            (self.root/'a.csv').write_bytes(data)
            self.assertEqual(self.tick()['state'],'error')
    def test_escape_duplicate_and_pin(self):
        for name in ('../a','c:/data','/etc/file','a/./b'):
            with self.assertRaises(ValueError):m.path(self.root,name)
        (self.root/'plan.json').write_text('{"schema":1,"schema":1}')
        self.assertEqual(self.tick()['state'],'error')
        self.assertEqual(self.tick()['state'],'error')
    def test_device_disagreement_and_bound(self):
        self.assertEqual(m.stats([[0,4294967295]])['signed'],4294967295)
        with self.assertRaises(ValueError):m.compare([{'count':0}],[{'count':1}])
        with self.assertRaises(ValueError):m.compare([],[])
        with self.assertRaises(ValueError):m.compare([{'count':0}],[])
    def test_bad_baseline_cannot_become_a_pass(self):
        self.assertEqual(self.tick()['state'],'pass')
        (self.root/'plan.json').write_text(json.dumps(self.plan,indent=1))
        for _ in range(2):self.assertEqual(self.tick()['state'],'review')
    def test_pin_check(self):
        (self.root/'pins.json').write_text(json.dumps({'sources':[self.plan['left']]}))
        self.assertEqual(m.sample(self.root,'plan.json',pins='pins.json')['state'],'pass')
        (self.root/'a.csv').write_bytes(self.left+b' ')
        self.assertNotEqual(m.sample(self.root,'plan.json',pins='pins.json')['state'],'pass')
        (self.root/'a.csv').write_bytes(self.left)
        self.assertEqual(m.sample(self.root,'plan.json',pins='pins.json')['recoveries'],1)
    def test_periodic_cli(self):
        r=subprocess.run([sys.executable,'-I','-B',m.__file__,self.root,'--plan','plan.json','--watch','--interval','1','--cycles','2'],capture_output=True,timeout=10)
        self.assertEqual(r.returncode,0,r.stderr)
        self.assertEqual(len(r.stdout.splitlines()),2)
    def test_no_silent_gpu_fallback(self):
        (self.root/'blocked.py').write_text('raise AssertionError()')
        r=m.sample(self.root,'plan.json',gpu=(str(self.root/'blocked.py'),'0'*64))
        self.assertEqual(r['state'],'error')
        self.assertIn('pin',r['issues'][0])
if __name__=='__main__':unittest.main()
