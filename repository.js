import { createClient } from '@supabase/supabase-js';
import { migrate,EMPTY } from './core.js';
const URL=import.meta.env.VITE_SUPABASE_URL?.trim();
const KEY=import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const supabase=URL&&KEY?createClient(URL,KEY):null;
const KEY_LOCAL='akhtai_v2';
export function loadLocal(){try{return migrate(JSON.parse(localStorage.getItem(KEY_LOCAL)||localStorage.getItem('akhtai_v1')||'null'))}catch{return structuredClone(EMPTY)}}
export function saveLocal(data){localStorage.setItem(KEY_LOCAL,JSON.stringify(data))}
export async function loadCloud(userId){
 const {data,error}=await supabase.from('akhtai_state').select('data,revision').eq('user_id',userId).maybeSingle();
 if(error)throw error;
 return data?{state:migrate(data.data),revision:data.revision}:{state:structuredClone(EMPTY),revision:null};
}
export async function saveCloud(userId,state,revision){
 if(revision===null){
  const {data,error}=await supabase.from('akhtai_state').insert({user_id:userId,data:state,revision:1}).select('revision').single();
  if(error)throw new Error('تعذر إنشاء بيانات الحساب. أعد تحميل البيانات: '+error.message);
  return data.revision;
 }
 const {data,error}=await supabase.from('akhtai_state').update({data:state,revision:revision+1,updated_at:new Date().toISOString()}).eq('user_id',userId).eq('revision',revision).select('revision').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('تغيرت البيانات من جهاز آخر. أعد تحميلها قبل إجراء التعديل.');
 return data.revision;
}
export async function analyze(form){
 if(!supabase)throw new Error('يلزم إعداد Supabase وتفعيل وظيفة AI.');
 const {data,error}=await supabase.functions.invoke('analyze-question',{body:{question:form.question,wrong:form.wrong,correct:form.correct,image:form.image||null}});
 if(error){let detail='';try{detail=(await error.context?.json())?.error||''}catch{} throw new Error(detail||'تعذّر التحليل. تحقق من تسجيل الدخول وإعداد وظيفة AI.')}
 if(data?.error)throw new Error(data.error);
 if(!data||typeof data.question!=='string'||!Array.isArray(data.extras))throw new Error('نتيجة التحليل غير مكتملة.');
 return data;
}
