import {readFileSync,writeFileSync} from 'fs';import {gzipSync} from 'zlib';
const M='../models/onnx-community/';const F=[
['m/config.json','moonshine-base-ONNX/config.json'],['m/generation_config.json','moonshine-base-ONNX/generation_config.json'],['m/preprocessor_config.json','moonshine-base-ONNX/preprocessor_config.json'],['m/tokenizer.json','moonshine-base-ONNX/tokenizer.json'],['m/tokenizer_config.json','moonshine-base-ONNX/tokenizer_config.json'],['m/onnx/encoder_model_quantized.onnx','moonshine-base-ONNX/onnx/encoder_model_quantized.onnx'],['m/onnx/decoder_model_merged_quantized.onnx','moonshine-base-ONNX/onnx/decoder_model_merged_quantized.onnx'],
['p/config.json','pyannote-segmentation-3.0/config.json'],['p/preprocessor_config.json','pyannote-segmentation-3.0/preprocessor_config.json'],['p/onnx/model_quantized.onnx','pyannote-segmentation-3.0/onnx/model_quantized.onnx'],
['w/config.json','wespeaker-voxceleb-resnet34-LM/config.json'],['w/preprocessor_config.json','wespeaker-voxceleb-resnet34-LM/preprocessor_config.json'],['w/onnx/model_quantized.onnx','wespeaker-voxceleb-resnet34-LM/onnx/model_quantized.onnx']];
const bufs=F.map(([,s])=>readFileSync(M+s));bufs.push(readFileSync('/home/user/lingo-engine-x/node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm'));F.push(['ort.wasm','']);
let off=0;const files=F.map(([p],i)=>{const o={path:p,off,len:bufs[i].length};off+=o.len;return o});
const b=gzipSync(Buffer.concat(bufs),{level:9}).toString('base64');const P=14999996,parts=[];
for(let i=0;i*P<b.length;i++){const n=`asr-p${String(i).padStart(2,'0')}.txt`;writeFileSync(n,b.slice(i*P,(i+1)*P));parts.push(n)}
writeFileSync('asr-manifest.json',JSON.stringify({v:'1',total:off,chars:b.length,parts,files})+'\n');console.log('roh',off/1e6,'text',b.length/1e6,parts.length)
