(()=>{
const score=document.querySelector('#score'),slider=document.querySelector('#score-size');if(!score||!slider)return;
const output=document.querySelector('#score-size-value'),key='yuanzi-score-size-v1';let value=100;
function apply(next,remember=true){const bounds=score.getBoundingClientRect(),top=bounds.top+scrollY,toolbar=document.querySelector('.site-toolbar').offsetHeight,oldY=scrollY;const within=oldY+toolbar>=top&&oldY<top+bounds.height;const fraction=Math.max(0,Math.min(1,(oldY+toolbar-top)/Math.max(1,bounds.height)));
value=Math.max(50,Math.min(100,Math.round(next/5)*5));slider.value=value;output.textContent=value+'%';score.style.width=value+'%';document.querySelector('#zoom-out').disabled=value===50;document.querySelector('#zoom-in').disabled=value===100;
if(remember){try{localStorage.setItem(key,String(value))}catch(e){}document.dispatchEvent(new Event('score-size-change'))}
scrollTo(0,remember&&within?top+score.getBoundingClientRect().height*fraction-toolbar:oldY);
}
slider.addEventListener('input',()=>apply(Number(slider.value)));document.querySelector('#zoom-out').addEventListener('click',()=>apply(value-10));document.querySelector('#zoom-in').addEventListener('click',()=>apply(value+10));document.querySelector('#zoom-reset').addEventListener('click',()=>apply(100));try{const saved=Number(localStorage.getItem(key));if(Number.isFinite(saved)&&saved>=50&&saved<=200)value=Math.min(100,saved)}catch(e){}apply(value,false);try{localStorage.setItem(key,String(value))}catch(e){}
})();