const Library=(()=>{
const local=location.protocol==='http:'&&location.hostname==='127.0.0.1';
async function api(path,options){
 let r;
 try{r=await fetch(path,options)}catch{
  throw Error('无法连接本地保存服务。请重新运行「启动吉他练习室.pyw」，使用启动器打开的页面。');
 }
 if(!r.ok){
  if(r.status===413)throw Error('文件过大，请分批导入。');
  if(r.status===400)throw Error('保存请求被拒绝。请检查文件和曲名，或重新启动练习室。');
  throw Error('本地服务未就绪或版本过旧。请使用新版启动器打开页面。');
 }
 return r.json()
}
async function checkCreate(){
 let r;
 try{r=await fetch('/library-custom',{cache:'no-store'})}catch{}
 if(!r?.ok)throw Error('当前地址的服务不支持新增曲子。请使用新版启动器打开页面。');
}
async function autoSave(i,files,mode){
 if(mode==='create')await checkCreate();
 if(files.reduce((n,f)=>n+f.size,0)>536800000)throw Error('文件过大，请分批导入。');
 const meta={...i,mode,files:[]},payload=[];
 for(const f of files){
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}[f.type];
 if(!ext)throw Error('请选择 JPG、PNG、WebP 图片或 PDF。');
 let bytes;
 try{bytes=await f.arrayBuffer()}catch{throw Error('读不到文件「'+f.name+'」。请重新选择本地文件。')}
 const snapshot=new Blob([bytes],{type:f.type});
 if(ext==='pdf'){const doc=await openPDF(snapshot);await doc.destroy()}else (await createImageBitmap(snapshot)).close();
 meta.files.push({size:snapshot.size,ext});payload.push(snapshot)
 }
 return await api('/library-save',{method:'POST',headers:{'X-Guitar':'1'},body:new Blob([JSON.stringify(meta)+'\n',...payload])});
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
return {local,keys,settings,read,choose,error,openPDF,ready,normalize,checkCreate,
 create:(i,files)=>autoSave(i,normalize(files),'create'),
 custom:()=>local?api('/library-custom'):Promise.resolve([])}
})();

const RemoveSong=(()=>{
 const css=document.createElement('style');
 css.textContent=`
 .remove-track{position:relative;z-index:1;display:inline-flex;align-items:center;justify-content:center;border:0;background:none;color:#846d61;cursor:pointer;padding:5px;border-radius:6px;flex:none}
 .remove-track:hover,.remove-track:focus-visible{background:#f8e4df;color:#a4392b}
 #vocal .sources .remove-track{margin:0;padding:3px;background:none;color:#985649}
 .song-entry>.remove-track{position:absolute;bottom:12px;left:10px}
 .song-entry:has(>.remove-track) .card-meta{padding-left:27px;min-height:30px}
 .confirm-removal{width:min(375px,92vw);padding:23px;color:#22352c;background:#fffefa;border:1px solid #dedfd4;border-radius:15px}
 .confirm-removal::backdrop{background:#192c245c}
 .confirm-removal h2{font-size:18px;margin:0;overflow-wrap:anywhere;display:block}
 .confirm-removal p{font-size:14px;margin:12px 0 20px}
 .confirm-removal div{display:flex;gap:10px;justify-content:flex-end}
 .confirm-removal button{border:0;padding:8px 15px;cursor:pointer;background:#e9ede6;border-radius:8px;font-size:14px}
 .confirm-removal button:last-child{background:#a13f31;color:white}
 `;document.head.append(css);
 function attach(parent,id,name){
  if(!Library.local)return;
  const b=document.createElement('button');b.type='button';b.className='remove-track';b.title='删除曲子';b.setAttribute('aria-label','删除《'+name+'》');
  b.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>';
  parent.append(b);
  b.onclick=e=>{
   e.preventDefault();e.stopPropagation();
   const d=document.createElement('dialog');d.className='confirm-removal';
   d.innerHTML='<h2 id="remove-title"></h2><p></p><div><button autofocus>取消</button><button>确认删除</button></div>';
   d.setAttribute('aria-labelledby','remove-title');
   d.querySelector('h2').textContent='删除《'+name+'》？';
   d.querySelector('p').textContent=id.startsWith('custom-')?'曲子和全部谱页将移到项目的「曲库回收站」。原始文件不受影响。':'从曲库移除这首曲子，保留原谱文件。';
   document.body.append(d);d.onclose=()=>d.remove();
   const [cancel,ok]=d.querySelectorAll('button');cancel.onclick=()=>d.close();
   ok.onclick=async()=>{
    ok.disabled=cancel.disabled=true;d.oncancel=ev=>ev.preventDefault();
    try{
     const r=await fetch('/library-delete',{method:'POST',headers:{'X-Guitar':'1'},body:JSON.stringify({id,confirmed:true})});
     if(!r.ok)throw Error();
     location.reload();
    }catch{d.querySelector('p').textContent='删除未确认，请刷新曲库检查后再试。';cancel.disabled=false;d.oncancel=null}
   };d.showModal()
  }
 }
 return {attach}
})();
