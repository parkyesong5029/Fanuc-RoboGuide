'use strict';
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const core=read('src/base/fanuc-roboguide-core.html'),start=core.indexOf('const MAGIC = 0xfeef0001;');
const compress=new Function('Buffer',core.slice(start,core.indexOf('function readCString(',start))+';return compressTP;')(Buffer);
const [original,direct]=vm.runInNewContext(read('src/v10/v10-vr-export.js')+'\n'+read('src/v10/v10-vr-direct.js')+'\n[RegisterVrExport,RegisterVrDirect]',{Uint8Array,DataView,FanucTpCodec:{compressVrPayload:compress}});
const rads=Math.PI/180, unpack=x=>Buffer.from(original.unpack(x));
const map=(n,make)=>Object.fromEntries(Array.from({length:n},(_,i)=>[i+1,make(i+1)]));
const blank=()=>({banks:{R:map(200,()=>({v:0,c:''})),PR:map(100,()=>({init:false,c:''}))}});
const field=(buf,off,n)=>buf.subarray(off,off+n).toString('latin1').split('\0',1)[0];
const state=blank();
state.banks.R[1]={v:-123,c:'1234567890abcdef'};
state.banks.R[100]={v:5,c:'CELL_100'};
state.banks.R[101]={v:5,c:'FEED HOLD'};
state.banks.R[104]={v:5,c:'CHECK-104'};
state.banks.R[2].v=1.25;
state.banks.PR[1]={init:true,rep:'C',cfg:'N U T, 0, 0, 0',x:100,y:-25,z:55,w:180,p:22,r:-90,c:'CART TARGET'.slice(0,10)};
state.banks.PR[2]={init:true,rep:'J',j:[-10,35,90,0,5,0],c:'JOINT POS'};
state.banks.PR[3].c='SET LATER';
const r=unpack(direct.encode('R',state).bytes),p=unpack(direct.encode('PR',state).bytes);
assert.equal(r.readInt32BE(77),-123);
assert.equal(r.readFloatBE(105),1.25);
assert.equal(field(r,57,17),state.banks.R[1].c);
assert.equal(r[73],0);
for (const i of [99,100,101,104]) {
  const o=57+28*(i-1);
  assert.equal(field(r,o,17),state.banks.R[i].c);
  assert.equal(r.readInt32BE(o+20),state.banks.R[i].v);
}
assert.equal(field(p,61,10),state.banks.PR[1].c);
assert.equal(field(p,153,10),state.banks.PR[2].c);
assert.equal(field(p,245,10),state.banks.PR[3].c);
assert.equal(p[61+22],2);assert.equal(p[61+55],0x30);
assert.deepEqual(Array.from({length:6},(_,k)=>p.readFloatBE(89+4*k)),[100,-25,55,180,22,-90]);
assert.equal(p[153+22],9);assert.deepEqual(Array.from({length:6},(_,k)=>p.readFloatBE(181+4*k)),state.banks.PR[2].j.map(x=>Math.fround(x*rads)));
assert.equal(p.readUInt32BE(273),0x7fffffff);
const noComments=structuredClone(state);
for(const bank of Object.values(noComments.banks))for(const slot of Object.values(bank))slot.c='';
for(const [kind,made,start,stride,count,fieldSize] of [['R',r,57,28,200,17],['PR',p,61,92,100,10]]){
  const without=unpack(direct.encode(kind,noComments).bytes), masked=Buffer.from(made);
  for(let i=0;i<count;i++)masked.fill(0,start+i*stride,start+i*stride+fieldSize);
  assert.deepEqual(masked,without,'comments must not alter any other record bytes');
}
for(const [kind,value] of [['R','X'.repeat(17)],['PR','X'.repeat(11)],['R','한글'],['PR','bad\n'],['R','NUL\0x']]){
 const invalid=blank();invalid.banks[kind][1].c=value;
 assert.throws(()=>direct.encode(kind,invalid),/코멘트/);
}
const bad=blank();bad.banks.PR[1]={...state.banks.PR[1],cfg:'F U T, 0, 0, 0'};
assert.throws(()=>direct.encode('PR',bad),/CONFIG/);
bad.banks.R[1].v=2**32+1;assert.throws(()=>direct.encode('R',bad),/정밀도/);
delete bad.banks.R[2];assert.throws(()=>direct.encode('R',bad),/전체/);
console.log('PASS direct VR: full tables, R types, Cartesian XYZ/WPR/config, joint radians, empty PR, byte-exact comments and unsupported comment rejection');

if(process.argv.includes('--private-samples')){
  const args=process.argv.slice(process.argv.indexOf('--private-samples')+1);
  const samples={R:unpack(fs.readFileSync(args[0])),PR:unpack(fs.readFileSync(args[1]))};
  const fixture=blank();
  for(let i=1;i<=200;i++){
    const o=57+28*(i-1), b=samples.R;
    const tag=b[o+17];assert([1,3].includes(tag));
    fixture.banks.R[i].v=tag===1?b.readInt32BE(o+20):b.readFloatBE(o+20);
    fixture.banks.R[i].c=field(b,o,17);
  }
  for(let i=1;i<=100;i++){
    const o=61+92*(i-1), b=samples.PR;
    fixture.banks.PR[i].c=field(b,o,10);
    if(b.readUInt32BE(o+28)===0x7fffffff)continue;
    const v=Array.from({length:6},(_,k)=>b.readFloatBE(o+28+k*4));
    if(b[o+22]===2){
      assert.equal(b.readUIntBE(o+52,3),0);assert([0,0x30].includes(b[o+55]));
      const [x,y,z,w,p,r]=v;Object.assign(fixture.banks.PR[i],{init:true,rep:'C',cfg:b[o+55]?'N U T, 0, 0, 0':'N D B, 0, 0, 0',x,y,z,w,p,r});
    }else{
      assert.equal(b[o+22],9);
      Object.assign(fixture.banks.PR[i],{init:true,rep:'J',j:v.map(x=>x/rads)});
    }
  }
  const tR=unpack(direct.encode('R',fixture).bytes),tPR=unpack(direct.encode('PR',fixture).bytes);
  assert.deepEqual(tR.subarray(0,57),samples.R.subarray(0,57));
  assert.deepEqual(tR.subarray(5657),samples.R.subarray(5657));
  assert.deepEqual(tPR.subarray(0,61),samples.PR.subarray(0,61));
  assert.deepEqual(tPR.subarray(9261),samples.PR.subarray(9261));
  for(let i=0;i<100;i++){
    const o=61+i*92;
    assert.deepEqual(tPR.subarray(o+28,o+92),samples.PR.subarray(o+28,o+92));
    assert(field(tPR,o,10)===field(samples.PR,o,10),'private PR comment mismatch');
  }
  for(let i=0;i<200;i++){
    const o=57+i*28;
    const t=tR[o+17]===1?tR.readInt32BE(o+20):tR.readFloatBE(o+20);
    assert(Object.is(t,fixture.banks.R[i+1].v));
    assert(field(tR,o,17)===field(samples.R,o,17),'private R comment mismatch');
  }
  console.log('PASS supplied private files: header/footer structure, numeric values, and position/representation data and R/PR comments at all slots');
}

if(process.argv.includes('--browser'))(async()=>{
  const {chromium}=require('playwright');
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try{
    for(const [file,width,height,theme] of [
      ['dist/fanuc-roboguide.html',1280,800,'light'],
      ['dist/fanuc-roboguide.html',1280,800,'dark'],
      ['mobile/index.html',844,390,'light'],
      ['mobile/index.html',390,844,'light'],
      ['mobile/touch.html',568,320,'light']
    ]){
      const mobile=file.startsWith('mobile/');
      const pg=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
      pg.setDefaultTimeout(20000);
      const errors=[];pg.on('pageerror',e=>errors.push(e.message));pg.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network');});
      await pg.goto(pathToFileURL(path.join(__dirname,'..',file)).href,{waitUntil:'domcontentloaded'});
      await pg.waitForFunction(()=>window.RobotCtrl?.regs[1]&&(!document.querySelector('#rg-start')||document.querySelector('#rg-start').hidden));
      await pg.evaluate(({banks,theme})=>{
        document.body.classList.toggle('theme-light',theme==='light');
        for(const [i,row] of Object.entries(banks.R))RobotCtrl.regs[i]={...row};
        for(const [i,row] of Object.entries(banks.PR))RobotCtrl.pregs[i]={...row};
      },{banks:state.banks,theme});
      if(file.endsWith('/touch.html')){
        await pg.locator('#rg-nav [data-page="tools"]').click();
        await pg.locator('#rg-tools button:has-text("레지스터 내보내기")').click();
      }else{
        await pg.locator('#menubar .menu-item').first().click();
        await pg.locator('#menubar [onclick="RegisterExport.open()"]').click();
      }
      async function checkFooter(expectCount){
        const stats=await pg.locator('#modal-ftr button:visible').evaluateAll(buttons=>buttons.map(el=>{
          const style=getComputedStyle(el);
          const contrast=(a,b)=>{
            const l=c=>c.match(/\d+/g).slice(0,3).map(v=>Number(v)/255)
              .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],.05);
            return Math.max(l(a),l(b))/Math.min(l(a),l(b));
          };
          const r=el.getBoundingClientRect();
          return {label:el.textContent,contrast:contrast(style.color,style.backgroundColor),
            hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
            inBounds:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth};
        }));
        assert.equal(stats.length,expectCount);
        for(const btn of stats)assert(btn.hit&&btn.inBounds&&btn.contrast>=4.5,JSON.stringify(btn));
      }
      await checkFooter(3);
      assert(await pg.locator('#reg-export-save').isDisabled());
      await pg.locator('[data-open-vr-direct]').click();
      assert.equal(await pg.locator('#direct-vr-export input[type=file]:visible, [data-direct-confirm], #direct-vr-preview').count(),0);
      const kind=pg.locator('[data-direct-kind]'),save=pg.locator('#direct-vr-save'),ack=pg.locator('[data-direct-ack]');
      const preview=pg.locator('[data-direct-values]');
      await preview.waitFor({state:'visible'});
      assert.match(await preview.inputValue(),/R\[100\] : CELL_100 = 5/);
      assert(await save.isDisabled());
      await checkFooter(2);
      async function download(expected,bytes){
        assert(await ack.isChecked());
        assert(!await save.isDisabled());
        const [d]=await Promise.all([pg.waitForEvent('download'),save.click()]);
        assert.equal(d.suggestedFilename(),expected);
        assert.deepEqual(unpack(fs.readFileSync(await d.path())),bytes);
      }
      await ack.check();
      await download('NUMREG.VR',r);
      await kind.selectOption('PR');
      assert.match(await preview.inputValue(),/PR\[3\] : SET LATER · 미기록/);
      assert(!await ack.isChecked());
      assert(await save.isDisabled());
      await ack.check();
      await download('POSREG.VR',p);
      await pg.evaluate(()=>{RobotCtrl.regs[100].c='한글';});
      await kind.selectOption('R');
      assert(await pg.locator('[data-direct-error]').isVisible());
      assert(!await preview.isVisible()&&!await save.isVisible());
      assert(!await ack.isChecked());
      await checkFooter(1);
      await pg.locator('#modal-ftr button:has-text("닫기")').click();
      assert(!await pg.locator('#modal-backdrop').isVisible());
      assert.deepEqual(errors,[]);
      await pg.close();console.log('PASS '+file+' '+width+'×'+height+' '+theme+' contrast, automatic preview, confirmation and exact download bytes');
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
