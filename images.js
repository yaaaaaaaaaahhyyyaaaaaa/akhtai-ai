export async function prepareImage(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('اختر صورة PNG أو JPG أو WebP.');
 if(file.size>8*1024*1024)throw new Error('الحد الأقصى للصورة الأصلية 8 ميجابايت.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,1500/Math.max(img.width,img.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  let result=canvas.toDataURL('image/jpeg',.86);
  for(let q=.72;result.length>550000&&q>=.3;q-=.12)result=canvas.toDataURL('image/jpeg',q);
  if(result.length>550000)throw new Error('الصورة كبيرة جدًا بعد الضغط؛ قصّ مساحة السؤال أو اختر صورة أصغر.');
  return result;
 } finally {URL.revokeObjectURL(url)}
}
