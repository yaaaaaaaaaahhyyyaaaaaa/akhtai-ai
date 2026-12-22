// Domain logic shared by the app and tests.
export const STATUSES = ['new','retry','mastered','archived'];
export const EMPTY = { version: 2, items: [], history: [] };
export const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now()+'-'+Math.random().toString(36).slice(2);
export const norm = (s) => String(s ?? '').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export const distinct = (list) => { const seen=new Set(); return list.filter(v=>{const k=norm(v); if(!k||seen.has(k)) return false; seen.add(k);return true;}); };
export const shuffle = (list, random=Math.random) => { const a=[...list]; for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
export function migrate(raw){
  if(!raw || !Array.isArray(raw.items)) return structuredClone(EMPTY);
  const items = raw.items.filter(x=>x && typeof x.correct==='string' && typeof x.wrong==='string' && norm(x.correct) && norm(x.wrong) && norm(x.correct)!==norm(x.wrong)).map(q=>({
    id: String(q.id || uid()), question: String(q.question || ('ما التصحيح الصحيح للعبارة التالية: '+q.wrong+'؟')), wrong: q.wrong, correct:q.correct,
    category: String(q.category||q.subject||'عام'), pattern: String(q.pattern||'غير مصنف'), explanation: String(q.explanation||''),
    extras:distinct(Array.isArray(q.extras)?q.extras.filter(s=>typeof s==='string' && norm(s)!==norm(q.correct) && norm(s)!==norm(q.wrong)):[]).slice(0,2),
    status: STATUSES.includes(q.status)?q.status:q.mastered?'mastered':'new',
    previousStatus:['new','retry','mastered'].includes(q.previousStatus)?q.previousStatus:'new',
    attempts:Math.max(0,Number(q.attempts)||0), mistakes:Math.max(0,Number(q.mistakes)||0),
    image:typeof q.image==='string' && /^data:image\/(jpeg|png|webp);base64,/.test(q.image)?q.image:'',
    showImage:!!q.showImage, createdAt:q.createdAt || new Date().toISOString()
  }));
  return {version:2, items:[...new Map(items.map(x=>[x.id,x])).values()], history:Array.isArray(raw.history)?raw.history.filter(x=>x && Number.isFinite(x.count) && Number.isFinite(x.total) && x.total>0):[]};
}
function numberValue(s) { const str=String(s).replace(/[٠-٩]/g,x=>'٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/[۰-۹]/g,x=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(x)).replace('٫','.').trim(); return /^-?\d+(?:\.\d+)?$/.test(str)?Number(str):NaN; }
export function localSuggest(form, bank=[]){
  const wrong=String(form.wrong||'').trim(),correct=String(form.correct||'').trim(), q=String(form.question||'').trim(), n=numberValue(correct);
  let pattern='معلومات عامة', category=form.category||'عام', extra=[];
  if(Number.isFinite(n)){
    pattern='إجابة عددية'; category=form.category||'رياضيات';
    const delta=Math.max(1,Math.round(Math.abs(n)*.05));
    extra=[String(Number((n-delta).toFixed(8))),String(Number((n+delta).toFixed(8))),String(Number((n+2*delta).toFixed(8)))].filter(x=>numberValue(x)!==numberValue(wrong));
  } else if (/^[a-z\s'-]+$/i.test(correct) && /[a-z]/i.test(q)){
    pattern='لغة إنجليزية'; category=form.category||'إنجليزي';
  }
  const peers=bank.filter(x=>norm(x.category)===norm(category) && x.question!==q).flatMap(x=>[x.correct]);
  const candidates=[...extra,...peers];
  return {pattern,category,extras:distinct(candidates).filter(x=>norm(x)!==norm(correct)&&norm(x)!==norm(wrong)).slice(0,2), explanation:'', warning:'اقتراح محلي مبني على قواعد بسيطة، وليس تحليل AI. راجع الخيارات أو أضفها يدويًا.'};
}
export function validateQuestion(form){
  if(!norm(form.question)) return 'أدخل نص السؤال أو راجع النص المستخرج من الصورة.';
  if(!norm(form.wrong)||!norm(form.correct)) return 'أدخل الإجابة الخاطئة والصحيحة.';
  if(norm(form.wrong)===norm(form.correct)) return 'الإجابتان متطابقتان.';
  const extras=(form.extras||[]).filter(x=>norm(x));
  if(distinct([form.wrong,form.correct,...extras]).length!==extras.length+2) return 'أزل الخيارات المتكررة أو المطابقة للإجابة الصحيحة.';
  if(extras.length>2) return 'الحد الأقصى خياران إضافيان.';
  return '';
}
export function saveQuestion(state,form,editing=null){
  const error=validateQuestion(form); if(error) throw new Error(error);
  const original=state.items.find(x=>x.id===editing);
  const changed = original && ['question','correct','wrong'].some(k=>norm(original[k])!==norm(form[k]));
  const item={id:original?.id||uid(),question:form.question.trim(),wrong:form.wrong.trim(),correct:form.correct.trim(),category:(form.category||'عام').trim()||'عام',pattern:form.pattern||'غير مصنف',extras:distinct(form.extras||[]).map(s=>s.trim()).slice(0,2),explanation:(form.explanation||'').trim(),image:form.image||'',showImage:!!form.showImage,createdAt:original?.createdAt||new Date().toISOString(),status:changed&&original.status!=='archived'?'new':original?.status||'new',previousStatus:changed?'new':original?.previousStatus||'new',attempts:original?.attempts||0,mistakes:original?.mistakes||0};
  return {...state,items:original?state.items.map(x=>x.id===item.id?item:x):[item,...state.items]};
}
export function eligible(items,source='active',category='all'){
 return items.filter(x=>(source==='all'||(source==='active'?['new','retry'].includes(x.status):x.status===source))&&(category==='all'||x.category===category));
}
export function beginQuiz(items,source,count,category='all',random=Math.random){
 const pool=eligible(items,source,category);
 const n=Number(count);
 if(!Number.isInteger(n)||n<1||n>pool.length) throw new Error('حدد عددًا من 1 إلى عدد الأسئلة المتاحة.');
 return {id:uid(),source,startedAt:new Date().toISOString(),questions:shuffle(pool,random).slice(0,n).map(q=>({...q,options:shuffle(distinct([q.correct,q.wrong,...q.extras]),random)})),answers:[],index:0};
}
export function recordAnswer(quiz,choice){
 const q=quiz.questions[quiz.index];
 if(!q || quiz.answers.length!==quiz.index || !q.options.includes(choice)) throw new Error('تعذّر تسجيل الإجابة.');
 return {...quiz,answers:[...quiz.answers,{id:q.id,question:q.question,choice,correctAnswer:q.correct,correct:norm(choice)===norm(q.correct),explanation:q.explanation}]};
}
export function finishQuiz(state,quiz){
 if(quiz.answers.length!==quiz.questions.length || !quiz.questions.length) throw new Error('أكمل جميع الأسئلة أولًا.');
 if(state.history.some(h=>h.id===quiz.id)) return state;
 const byId=new Map(quiz.answers.map(a=>[a.id,a]));
 const items=state.items.map(q=>{const a=byId.get(q.id);return a?{...q,status:a.correct?'mastered':'retry',attempts:q.attempts+1,mistakes:q.mistakes+(a.correct?0:1)}:q;});
 const record={id:quiz.id,date:new Date().toISOString(),count:quiz.answers.filter(a=>a.correct).length,total:quiz.questions.length,answers:quiz.answers};
 return {...state,items,history:[record,...state.history]};
}
export function setStatus(state,id,status){
 if(!STATUSES.includes(status)) throw new Error('حالة غير صالحة.');
 return {...state,items:state.items.map(q=>q.id===id?{...q,status,previousStatus:status==='archived'?(q.status==='archived'?q.previousStatus:q.status):q.previousStatus}:q)};
}
export const restore=(state,id)=>{const q=state.items.find(x=>x.id===id);return q&&q.status==='archived'?setStatus(state,id,q.previousStatus||'new'):state};
export const remove=(state,id)=>({...state,items:state.items.filter(q=>q.id!==id)});
export function addDemo(state){
 const examples=[
 {question:'ما عاصمة أستراليا؟',wrong:'سيدني',correct:'كانبرا',extras:['ملبورن','بيرث'],category:'جغرافيا',pattern:'معلومة',explanation:'كانبرا هي العاصمة الفيدرالية لأستراليا.'},
 {question:'كم يساوي 7 × 8؟',wrong:'54',correct:'56',extras:['48','64'],category:'رياضيات',pattern:'حساب',explanation:'7 × 8 = 56'},
 {question:'ما الماضي البسيط من الفعل go؟',wrong:'goed',correct:'went',extras:['gone','goes'],category:'إنجليزي',pattern:'قواعد',explanation:'Go فعل غير منتظم، وماضيه went.'}
 ];
 return examples.reduce((s,x)=>s.items.some(q=>norm(q.question)===norm(x.question))?s:saveQuestion(s,x),state);
}
