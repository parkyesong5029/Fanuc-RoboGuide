'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const html = read('src/base/fanuc-roboguide-core.html');
const i = html.indexOf('const MAGIC = 0xfeef0001;');
const encode = new Function('Buffer', html.slice(i, html.indexOf('function readCString(', i)) + '\nreturn compressTP;')(Buffer);
const api = vm.runInNewContext(read('src/v10/v10-vr-export.js') + '\nRegisterVrExport;', {
  Uint8Array, DataView, FanucTpCodec: { compressVrPayload: encode }
});
function synthetic(isR) {
  const [n,stride,start,key,maximum,size] = isR ? [200,28,57,'NUMREG','MAXREGNUM',5676] : [100,92,61,'POSREG','MAXPREGNUM',11301];
  const b = Buffer.alloc(size);
  const text=(o,s)=>b.write(s,o,'latin1');
  text(0,'\x41\xce\xfd');text(3,'*'+key+'*');text(23,'\xfc$$VERSION\0');text(41,'\xfc$'+key+'\0');
  b.writeUInt16BE(isR?n:1,53);b.writeUInt16BE(isR?stride:4+n*stride,55);
  if (!isR) { b.writeUInt16BE(n,57); b.writeUInt16BE(stride,59); }
  for(let k=0;k<n;k++){
    const o=start+k*stride;
    if(isR){b[o+17]=k===1?3:1;if(k===1)b.writeFloatBE(1.25,o+20);else b.writeInt32BE(k,o+20);}
    else {
      b.writeUInt32BE(k===2?0x20010906:0x24010200,o+20);b.writeUInt16BE(65535,o+24);
      for(let j=0;j<6;j++)k===1?b.writeUInt32BE(0x7fffffff,o+28+4*j):b.writeFloatBE(100+k+j,o+28+4*j);
      for(let j=0;j<3;j++)b.writeUInt32BE(0x7fffffff,o+56+4*j);
    }
  }
  const end=start+n*stride, tag='\xfc$'+maximum+'\0';
  text(end,tag);
  let p=end+tag.length;
  text(p,'\0\x10\xfd');b.writeUInt32BE(n,p+3);p+=7;
  if(!isR){text(p,'\xfc$EXPPREGCMT\0');b.writeUInt16BE(n,p+16);b.writeUInt16BE(20,p+18);}
  return b;
}
const r = synthetic(true), pr = synthetic(false);
const xy = {init:true,rep:'C',x:123.25,y:-45.5,z:202.125};
const state = {banks:{R:{1:{v:-123},2:{v:1.1}},PR:{1:xy,2:xy,3:xy}}};
const unpack = b => Buffer.from(api.unpack(b));
const inputR=encode(r), inputPR=encode(pr);
assert.deepEqual(unpack(inputR),r);
assert.deepEqual(unpack(inputPR),pr);
const rr=Buffer.from(r), pp=Buffer.from(pr);
rr.writeInt32BE(-123,77);rr.writeFloatBE(1.1,105);
[xy.x,xy.y,xy.z].forEach((x,i)=>pp.writeFloatBE(x,89+i*4));
assert.deepEqual(unpack(api.build('R',inputR,state,[1,2]).bytes),rr);
assert.deepEqual(unpack(api.build('PR',inputPR,state,[1]).bytes),pp);
assert.throws(()=>api.build('PR',inputPR,state,[1,2]),/미기록/);
assert.throws(()=>api.build('PR',inputPR,state,[3]),/직교/);
assert.throws(()=>api.build('PR',inputR,state,[1]));
assert.throws(()=>api.build('R',inputR,state,[1,1]));
assert.throws(()=>api.build('R',inputR,{banks:{R:{1:{v:1.25}}}},[1]),/정수/);
assert.throws(()=>api.build('R',inputR,{banks:{R:{1:{v:0}}}},[1]),/바뀐 항목/);
assert.throws(()=>unpack(inputR.subarray(0,-1)));
assert.throws(()=>unpack(Buffer.concat([inputR,Buffer.of(0)])));
console.log('PASS VR: synthetic export, byte preservation, round-trip, restricted slot types and malformed file rejection');
