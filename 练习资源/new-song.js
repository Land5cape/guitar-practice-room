(()=>{
const host=document.querySelector('[data-new-song]');
if(!host||!Library.local)return;
const type=host.dataset.newSong,vocal=type==='弹唱';
host.innerHTML='<button class="new-song">＋ 新增曲子</button>';
const d=document.createElement('dialog');d.className='new-song-dialog';
d.innerHTML=`<form><h2>新增${type}曲子</h2><label>曲名<input name="name" required maxlength="64"></label><label>${vocal?'歌手':'作者'}<input name="artist" required maxlength="64"></label><label>${vocal?'调性':'调弦'}<input name="key" maxlength="64" placeholder="选填"></label><label>Capo<input name="capo" maxlength="64" placeholder="选填，例如 3品"></label><label>曲谱图片或 PDF<input type="file" name="files" multiple required accept=".png,.jpg,.jpeg,.webp,.pdf"></label><p role="status"></p><footer><button type="button">取消</button><button type="submit">保存并打开</button></footer></form>`;
document.body.append(d);
const form=d.querySelector('form'),status=d.querySelector('p'),submit=form.querySelector('[type=submit]');
host.firstChild.onclick=async()=>{
 d.showModal();
 submit.disabled=true;
 status.textContent='正在检查本地保存服务…';
 try{await Library.checkCreate();status.textContent='';submit.disabled=false}
 catch(e){
  status.textContent=e.message;

 }
};
form.querySelector('button').onclick=()=>{if(!form.dataset.saving)d.close()};
d.oncancel=e=>{if(form.dataset.saving)e.preventDefault()};
const reader=id=>'/弹唱练习.html?id='+encodeURIComponent(id);
form.onsubmit=async e=>{
 e.preventDefault();const data=new FormData(form),i={type};
 for(const k of ['artist','name','key','capo'])i[k]=data.get(k).trim();
 if(!i.artist||!i.name){status.textContent='请填写曲名和歌手或作者';return}
 form.dataset.saving='1';submit.disabled=true;status.textContent='正在保存…';
 try{location.href=reader((await Library.create(i,data.getAll('files'))).id)}
 catch(e){status.textContent=e.message;submit.disabled=false;delete form.dataset.saving}
};
if(vocal)return;
const section=document.createElement('section');
section.className='tuning-section';section.hidden=true;
section.innerHTML='<div class="section-heading"><h2>我的曲谱</h2></div><div class="song-grid"></div>';
document.querySelector('.library').prepend(section);
const search=document.querySelector('#search');
function applyFilter(){
 const q=search.value.trim().toLowerCase(),cards=[...section.querySelectorAll('.song-entry')];
 for(const card of cards)card.hidden=!card.firstChild.dataset.search.toLowerCase().includes(q);
 section.hidden=!cards.some(card=>!card.hidden);
 const empty=document.querySelector('#empty');empty.hidden=!section.hidden;
 empty.textContent=cards.length?'没有匹配的曲目':'还没有曲谱，点击「新增曲子」导入。'
}
search.addEventListener('input',applyFilter);
window.addEventListener('pageshow',async()=>{
 const grid=section.lastChild;grid.replaceChildren();
 for(const i of await Library.custom()){
  if(i.type!==type)continue;
  const wrap=document.createElement('div');wrap.className='song-entry';
  const a=document.createElement('a');a.className='song-card';a.href=reader(i.id);a.dataset.search=[i.name,i.artist,i.key].join(' ');
  for(const [tag,text] of [['h3',i.name],['p',[i.artist,i.key].filter(Boolean).join(' · ')]]){
   const el=document.createElement(tag);el.textContent=text;a.append(el)
  }
  if(i.capo){const foot=document.createElement('div');foot.className='card-meta';foot.textContent='Capo '+i.capo;a.append(foot)}
  wrap.append(a);RemoveSong.attach(wrap,i.id,i.name);grid.append(wrap)
 }
 applyFilter()
});
})();
