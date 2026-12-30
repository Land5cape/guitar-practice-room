const Library=(()=>{
const local=location.protocol==='http:'&&location.hostname==='127.0.0.1';
async function api(path,options){const r=await fetch(path,options);if(!r.ok)throw Error('保存服务未响应，请重新打开启动吉他练习室。');return r.json()}
async function autoSave(i,files,mode){
 const meta={...i,mode,files:[]};
 for(const f of files){
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}[f.type];
 if(!ext)throw Error('请选择图片或 PDF。');
 if(ext==='pdf'){const doc=await openPDF(f);await doc.destroy()}else (await createImageBitmap(f)).close();
 meta.files.push({size:f.size,ext})
 }
 return await api('/library-save',{method:'POST',headers:{'X-Guitar':'1'},body:new Blob([JSON.stringify(meta)+'\n',...files])});
}

const ready=Promise.resolve();
async function keys(){return local?new Set((await api('/library-list')).map(k=>'@disk:'+k)):new Set()}
function settings(){return {}}
async function read(i,onSettings){
 if(!local)return [];
 const paths=await api('/library-read?id='+encodeURIComponent(i.id));
 onSettings?.(settings(paths));
 return Promise.all(paths.map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('无法读取项目副本');return r.blob()}))
}
let pdf;
async function openPDF(file){
 if(!pdf)pdf=new Promise((ok,no)=>{const s=document.createElement('script');s.onload=ok;s.onerror=no;s.src='练习资源/pdf.js';document.head.append(s)}).then(()=>window.pdfModule).catch(e=>{pdf=null;throw e});
 return (await pdf).getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise
}
function error(e){if(e.name!=='AbortError')alert(e.message||'保存失败，请重新启动吉他练习室。')}
function normalize(files){return [...files].map(f=>{const type=({jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',pdf:'application/pdf'})[f.name.split('.').pop().toLowerCase()];return type&&type!==f.type?new File([f],f.name,{type}):f}).sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))}
function choose(i,mode,done){
 if(!local){alert('请双击「启动吉他练习室.pyw」开启自动保存。');return}
 const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf';
 input.onchange=async()=>{const files=normalize(input.files);if(!files.length)return;
 const buttons=[...document.querySelectorAll('button.import')];buttons.forEach(b=>b.disabled=true);
 const status=document.createElement('div');status.setAttribute('role','status');status.style='position:fixed;bottom:90px;left:50%;transform:translateX(-50%);padding:7px 14px;border-radius:7px;background:#224b39;color:white;z-index:100;font-size:13px;white-space:nowrap';status.textContent='正在保存 '+files.length+' 个文件…';document.body.append(status);
 try{if(await autoSave(i,files,mode))done()}catch(e){error(e)}finally{status.remove();buttons.forEach(b=>b.disabled=false)}};
 input.click()
}
return {local,keys,settings,read,choose,error,openPDF,ready,normalize,
 create:(i,files)=>autoSave(i,normalize(files),'create'),
 custom:()=>local?api('/library-custom'):Promise.resolve([])}
})();
