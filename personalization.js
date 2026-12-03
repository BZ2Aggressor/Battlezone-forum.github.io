// Personalization utilities. Images are rasterized locally, cropped and stripped of source metadata.
export const imageSpecs={
 avatar_data:{width:192,height:192,max:48000,quality:.86},
 banner_data:{width:960,height:320,max:180000,quality:.84},
 background_data:{width:1280,height:800,max:330000,quality:.82}
};
export function safeImage(value,kind){
 const spec=imageSpecs[kind];if(!spec||typeof value!=='string'||value.length>spec.max)return '';
 return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:'';
}
export async function prepareImage(file,kind){
 const spec=imageSpecs[kind];if(!spec||!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');
 if(file.size>10*1024*1024)throw Error('Choose an image smaller than 10 MB.');
 const url=URL.createObjectURL(file), img=new Image();
 try{
  img.src=url;await img.decode();
  const sw=img.naturalWidth,sh=img.naturalHeight;if(!sw||!sh||sw*sh>40000000)throw Error('Image is too large. Choose one under 40 megapixels.');
  const cv=document.createElement('canvas');cv.width=spec.width;cv.height=spec.height;
  const ctx=cv.getContext('2d');if(!ctx)throw Error('Image processing is unavailable in this browser.');
  ctx.fillStyle='#313338';ctx.fillRect(0,0,cv.width,cv.height);
  const scale=Math.max(cv.width/sw,cv.height/sh),w=cv.width/scale,h=cv.height/scale;
  ctx.drawImage(img,(sw-w)/2,(sh-h)/2,w,h,0,0,cv.width,cv.height);
  for(let q=spec.quality;q>=.20;q-=.08){const data=cv.toDataURL('image/jpeg',q);if(safeImage(data,kind))return data}
  throw Error('This image cannot be compressed enough. Try a simpler image.');
 }finally{URL.revokeObjectURL(url)}
}
export function clampDim(value){const n=Number(value);return Number.isFinite(n)?Math.max(55,Math.min(95,Math.round(n))):75}
const storageKey=id=>'bz-hq-personal-chat-v1:'+id;
export function readChat(id){
 if(!id)return {background_data:'',dim:75};
 try{const value=JSON.parse(localStorage.getItem(storageKey(id))||'{}');return {background_data:safeImage(value.background_data,'background_data'),dim:clampDim(value.dim??75)}}catch{return {background_data:'',dim:75}}
}
export function saveChat(id,value){
 if(!id)throw Error('Select an account first.');
 const bg=safeImage(value.background_data,'background_data'),dim=clampDim(value.dim);
 if(!bg&&dim===75)localStorage.removeItem(storageKey(id));else localStorage.setItem(storageKey(id),JSON.stringify({background_data:bg,dim}));
}
export function paintChat(feed,value){
 const bg=safeImage(value.background_data,'background_data');
 feed.classList.toggle('personal-chat',!!bg);
 feed.style.backgroundImage=bg?'linear-gradient(rgba(20,21,24,'+clampDim(value.dim)/100+'),rgba(20,21,24,'+clampDim(value.dim)/100+')),url("'+bg+'")':'';
}
