#!/usr/bin/env python3
"""Qualify real Android payloads with ephemeral keys and simulated services."""
import sys,os,json,tarfile,tempfile,subprocess,shutil,sqlite3,gzip,hashlib,io
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path("install").resolve()))
import offgrid_unified as u
import offgrid_unified_update as d
import argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--legacy",type=Path,required=True)
parser.add_argument("--archive",type=Path,required=True)
parser.add_argument("--revision",required=True)
args=parser.parse_args()
legacy=args.legacy.resolve()
new=args.archive.resolve()
revision=args.revision
assert len(revision)==40 and all(c in "0123456789abcdef" for c in revision)
def sign(mf,key,sig):
 subprocess.run(["node","-e","const c=require('node:crypto'),f=require('node:fs');f.writeFileSync(process.argv[3],c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])));",str(mf),str(key),str(sig)],check=True)
def pack(output, pairs):
 with tarfile.open(output,"w:gz",compresslevel=1) as tar:
  for file,name in pairs: tar.add(file,arcname=name,recursive=False)
class Reader:
 def __init__(self,f):self.f=f;self.h=hashlib.sha256()
 def read(self,n=-1):
  b=self.f.read(n);self.h.update(b);return b
with tempfile.TemporaryDirectory(prefix="offgrid-unified-qualify-",dir="/private/tmp") as temp:
 t=Path(temp); root=t/"offgrid-prebuilt";root.mkdir(mode=0o700)
 subprocess.run(["node","-e","const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}));f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}));",str(t/"private"),str(t/"public")],check=True)
 fp=u.key_fingerprint(t/"public")
 with u.authenticated_distribution(legacy,expected_sha=u.LEGACY_BUNDLE_SHA) as (work,original):
  shutil.copyfile(work/"offgrid-android-arm64.tar.gz",t/"legacy-payload.tar.gz")
  mf=dict(original);mf["files"]=dict(original["files"]);mf["files"]["public-key.pem"]=u.digest(t/"public")
  (t/"legacy.json").write_text(json.dumps(mf));sign(t/"legacy.json",t/"private",t/"legacy.sig")
  (t/"bundle").mkdir()
  for src,name in ((t/"legacy.json","distribution.json"),(t/"legacy.sig","distribution.sig"),(t/"public","public-key.pem"),(t/"legacy-payload.tar.gz","offgrid-android-arm64.tar.gz")):
   shutil.copyfile(src,t/"bundle"/name)
  subprocess.run(["tar","-xzf",str(work/"offgrid-android-arm64.tar.gz"),"-C",str(t)],check=True)
 release=root/"releases"/u.LEGACY_REV;release.parent.mkdir()
 next(p for p in t.iterdir() if p.is_dir() and p.name.startswith("offgrid-android-arm64-")).rename(release)
 shutil.copytree(release/"supervisor",root/"supervisor")
 launcher=t/"offgrid"
 subprocess.run(["tar","-xOzf",str(legacy),"offgrid-v1.0.3-android-arm64/offgrid-command.sh"],stdout=launcher.open("wb"),check=True)
 binding=t/"binding";binding.write_text(str(root))
 (root/"current").symlink_to("releases/"+u.LEGACY_REV)
 (root/"config").mkdir();env=root/"config/runtime.env";env.write_text("export PORT='8080'\n");env.chmod(0o600)
 (root/"data").mkdir();db=root/"data/nomad.db"
 with sqlite3.connect(db) as c:
  c.execute("create table accounts (id integer primary key, name text)")
  c.execute("insert into accounts values (1,'fixture-owner')")
 before=u.digest(db)
 pins=dict(fingerprint=fp,source_revision=u.LEGACY_REV,bundle_sha=None,launcher_sha=u.LEGACY_LAUNCHER)
 u.enroll(root,t/"bundle",launcher,binding,**pins)
 u.enroll(root,t/"bundle",launcher,binding,**pins)
 ctx=d.context(root,launcher,binding,fp,d.CORE_SHA)
 payload=t/"payload.tar.gz";files=[];links=[]
 prefix="offgrid-android-arm64-"+revision[:7]+"/"
 with tarfile.open(new,"r|gz") as src,payload.open("xb") as raw,gzip.GzipFile(fileobj=raw,mode="wb",mtime=0,compresslevel=1) as gz,tarfile.open(fileobj=gz,mode="w|") as out:
  for m in src:
   if m.name.rstrip("/")==prefix.rstrip("/"):continue
   assert m.name.startswith(prefix)
   name=m.name[len(prefix):].rstrip("/"); n=tarfile.TarInfo(name);n.mode=m.mode
   if m.isdir():n.type=tarfile.DIRTYPE;out.addfile(n)
   elif m.issym():n.type=tarfile.SYMTYPE;n.linkname=m.linkname;out.addfile(n);links.append(dict(path=name,target=m.linkname))
   elif m.isfile():
    n.size=m.size;r=Reader(src.extractfile(m));out.addfile(n,r)
    files.append(dict(path=name,size=m.size,sha256=r.h.hexdigest()))
   else:raise ValueError(name)
 runtime=dict(platform="android",architecture="arm64",nodeMajor=24,nodeAbi=137)
 mf=dict(format=1,packageFormat=1,version="1.0.5",revision=revision,sourceRevision=revision,**runtime,
         requiredRuntime=runtime,supportedFrom=[dict(installType="prebuilt",revision=u.LEGACY_REV)],
         database=dict(schemaFrom=0,schemaTo=0,migrations=[]),
         package=dict(format=1,sha256=u.digest(payload),bytes=payload.stat().st_size,files=files,symlinks=links),
         nativeModules=["better-sqlite3"],optionalServices={"preserve":True},signer=dict(keyId=u.KEY_ID),
         releaseProvenance=dict(kind="unified-production-update",keyId=u.KEY_ID),
         storage=dict(requiredBytes=2*1024**3,safetyMarginBytes=64*1024**2))
 (t/"manifest.json").write_text(json.dumps(mf));sign(t/"manifest.json",t/"private",t/"manifest.sig")
 archive=t/"update.tar.gz"
 pack(archive,[(t/n,n) for n in ("manifest.json","manifest.sig","payload.tar.gz")])
 state=d.prepare(ctx,archive,u.digest(archive),probe_native=False)
 with patch.object(d.checkpoint,"health_check"):
  d.activate(ctx,state["id"],"ACTIVATE "+state["id"],run_supervisor=lambda *a:None,verify_process=lambda *a:None)
 final=d.context(root,launcher,binding,fp,d.CORE_SHA)
 assert final["descriptor"]["revision"]==revision and u.digest(db)==before
 print(json.dumps(dict(result="PASS",revision=revision,legacySource=u.LEGACY_REV,files=len(files),symlinks=len(links),
      fullPayloadEnrollment=True,signedUpdate=True,databasePreserved=True,
      limitation="Synthetic Android runtime, test signing key, mocked service and native execution")))
