import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {EMPTY,addDemo,beginQuiz,eligible,finishQuiz,localSuggest,migrate,recordAnswer,remove,restore,saveQuestion,setStatus,validateQuestion,norm} from './core.js';
import {supabase,loadLocal,saveLocal,loadCloud,saveCloud,analyze} from './repository.js';
import {prepareImage} from './images.js';
import './style.css';

const NAV=[['bank','▤','بنك أخطائي'],['add','＋','إضافة سؤال'],['quiz','▷','إنشاء اختبار'],['retry','↻','إعادة الاختبار'],['mastered','✓','المراجعة النهائية'],['archived','▣','الأرشيف'],['history','↗','النتائج']];
const STATUS={new:'جديد',retry:'يحتاج مراجعة',mastered:'المراجعة النهائية',archived:'مؤرشف'};
const blank={question:'',wrong:'',correct:'',category:'',pattern:'',extras:['',''],explanation:'',image:'',showImage:false};
const fmt=n=>Number(n).toLocaleString('ar-SA');
function App(){
 const [state,setState]=useState(loadLocal),[user,setUser]=useState(null),[revision,setRevision]=useState(null),[ready,setReady]=useState(!supabase),[cloudError,setCloudError]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [page,setPage]=useState('bank'),[editing,setEditing]=useState(null),[form,setForm]=useState({...blank}),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [draftWarning,setDraftWarning]=useState(''),[reviewed,setReviewed]=useState(true),[analyzing,setAnalyzing]=useState(false),[uploading,setUploading]=useState(false);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[source,setSource]=useState('active'),[quizCategory,setQuizCategory]=useState('all'),[count,setCount]=useState(1);
 const [quiz,setQuiz]=useState(null),[result,setResult]=useState(null),[email,setEmail]=useState(''),[loginOpen,setLoginOpen]=useState(false),[loginBusy,setLoginBusy]=useState(false);
 const categories=useMemo(()=>[...new Set(state.items.map(q=>q.category))].sort(),[state.items]);
 const available=eligible(state.items,source,quizCategory).length;
 const counts=Object.fromEntries(['new','retry','mastered','archived'].map(s=>[s,state.items.filter(x=>x.status===s).length]));
 useEffect(()=>{
   if(!supabase)return;
   let live=true;
   supabase.auth.getSession().then(({data,error})=>{if(live){if(error){setError('تعذر استعادة تسجيل الدخول.');setReady(true)}setUser(data.session?.user||null);if(!data.session)setReady(true)}}).catch(()=>{if(live){setReady(true);setError('تعذر الاتصال بخدمة الحسابات.')}});
   const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{setUser(session?.user||null)});
   return()=>{live=false;subscription.unsubscribe()}
 },[]);
 useEffect(()=>{
   let cancel=false;
   if(!user){setState(loadLocal());setRevision(null);setCloudError('');setReady(true);return;}
   setReady(false);setCloudError('');setQuiz(null);setResult(null);
   loadCloud(user.id).then(r=>{if(!cancel){setState(r.state);setRevision(r.revision);setReady(true);setLoginOpen(false)}}).catch(e=>{if(!cancel){setState(structuredClone(EMPTY));setCloudError(e.message);setReady(true)}});
   return()=>{cancel=true};
 },[user?.id]);
 useEffect(()=>{setCount(c=>available===0?1:Math.max(1,Math.min(c,available)))},[available]);
 async function commit(next,msg=''){
   if(lock.current||!ready||cloudError)return false;lock.current=true;setBusy(true);setError('');
   try{if(user){setRevision(await saveCloud(user.id,next,revision))}else{saveLocal(next)}setState(next);setNotice(msg);return true}
   catch(e){setError(e.name==='QuotaExceededError'?'مساحة الحفظ المحلي ممتلئة. صدّر نسخة احتياطية أو احذف بعض الصور.':e.message||'حدث خطأ أثناء الحفظ.');return false}
   finally{lock.current=false;setBusy(false)}
 }
 async function reloadCloud(){if(!user)return;setReady(false);try{const r=await loadCloud(user.id);setState(r.state);setRevision(r.revision);setCloudError('');setNotice('تم تحميل بيانات الحساب.')}catch(e){setCloudError(e.message)}finally{setReady(true)}}
 function navigate(next){if(busy||analyzing||uploading)return;if(quiz&&!result&&next!=='quiz'){if(!confirm('هل تريد إلغاء الاختبار الحالي؟ لن تُحسب الإجابات قبل إكماله.'))return;setQuiz(null)}
  setError('');setNotice('');setPage(next);setQuery('');setFilter('all');if(next==='add'){setEditing(null);setForm({...blank});setDraftWarning('');setReviewed(true)}if(next==='quiz'&&result){setQuiz(null);setResult(null)}}
 function edit(q){setPage('add');setEditing(q.id);setForm({...q,extras:[q.extras[0]||'',q.extras[1]||'']});setDraftWarning('');setReviewed(true);setError('')}
 function update(field,value){setForm(f=>({...f,[field]:value}));if(['question','wrong','correct','extras'].includes(field)&&draftWarning)setReviewed(false)}
 async function upload(e){let file=e.target.files?.[0];if(!file)return;setUploading(true);setError('');try{const img=await prepareImage(file);setForm(f=>({...f,image:img,showImage:false}));setDraftWarning('الصورة جاهزة للمعاينة. استخدم التحليل الذكي إذا كان متاحًا أو اكتب نص السؤال.');setReviewed(false)}catch(e){setError(e.message)}finally{setUploading(false);e.target.value=''}}
 async function suggest(kind){
   setError('');setNotice('');
   if(kind==='local'){
    if(!norm(form.question)||!norm(form.wrong)||!norm(form.correct)){setError('أدخل السؤال والإجابتين أولًا للاقتراح المحلي.');return}
    const r=localSuggest(form,state.items);setForm(f=>({...f,category:r.category,pattern:r.pattern,extras:[r.extras[0]||'',r.extras[1]||'']}));setDraftWarning(r.warning);setReviewed(false);return
   }
   if(!user){setError('سجّل دخولك إلى الحساب بعد إعداد Supabase لتفعيل AI.');return}
   if(!form.image&&!norm(form.question)){setError('ارفع صورة أو اكتب السؤال أولًا.');return}
   if(form.image&&!confirm('سيتم إرسال صورة السؤال والنص والإجابتين إلى خدمة الذكاء الاصطناعي. تأكد أنها لا تتضمن معلومات شخصية. متابعة؟'))return;
   setAnalyzing(true);
   try{const r=await analyze(form);const extras=r.extras.filter(x=>typeof x==='string'&&norm(x)!==norm(form.correct)&&norm(x)!==norm(form.wrong)).slice(0,2);
    setForm(f=>({...f,question:f.question.trim()||r.question,category:r.category||f.category,pattern:r.pattern||f.pattern,extras:[extras[0]||'',extras[1]||''],explanation:r.explanation||''}));
    setDraftWarning('راجع النص والخيارات ولا تعتمدها إذا كانت غير دقيقة. '+(r.warning||''));setReviewed(false)
   }catch(e){setError(e.message)}
   finally{setAnalyzing(false)}
 }
 async function submit(e){e.preventDefault();if(!reviewed){setError('راجع محتوى السؤال ثم فعّل مربع الاعتماد.');return}const clean={...form,extras:form.extras.filter(x=>norm(x))};const e2=validateQuestion(clean);if(e2){setError(e2);return}
  if(await commit(saveQuestion(state,clean,editing),editing?'تم تعديل السؤال.':'أضيف السؤال إلى بنك أخطائك.')){setPage('bank');setEditing(null);setForm({...blank});setDraftWarning('');setReviewed(true)}}
 function start(s=source,n=count,c=quizCategory){try{setError('');setResult(null);setQuiz(beginQuiz(state.items,s,n,c));setPage('quiz')}catch(e){setError(e.message)}}
 async function advance(){if(!quiz||quiz.answers.length!==quiz.index+1)return;if(quiz.index+1===quiz.questions.length){
   const next=finishQuiz(state,quiz);if(await commit(next,'تم حفظ النتائج وتحديث حالات الأسئلة.')){setResult(next.history.find(h=>h.id===quiz.id));setQuiz(null)}
  }else setQuiz(q=>({...q,index:q.index+1}));
 }
 function answer(choice){try{setQuiz(q=>q && q.answers.length===q.index ? recordAnswer(q,choice) : q)}catch(e){setError(e.message)}}
 async function archive(q){await commit(setStatus(state,q.id,'archived'),'تم نقل السؤال للأرشيف.')}
 async function restoreItem(q){await commit(restore(state,q.id),'تم استرجاع السؤال.')}
 async function returnToReview(q){await commit(setStatus(state,q.id,'retry'),'عاد السؤال لقائمة إعادة الاختبار.')}
 async function deleteItem(q){if(confirm('حذف السؤال نهائيًا؟ تبقى نتائج الاختبارات السابقة في السجل.'))await commit(remove(state,q.id),'تم حذف السؤال.')}
 function exportData(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='akhtai-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
 async function importData(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>8000000)throw new Error('الملف كبير جدًا.');const raw=JSON.parse(await file.text());if(!Array.isArray(raw.items))throw new Error('صيغة النسخة الاحتياطية غير صحيحة.');const incoming=migrate(raw);if(!confirm('دمج '+incoming.items.length+' سؤالًا جديدًا مع بياناتك الحالية؟ لن نستبدل الأسئلة الموجودة.'))return;const known=new Set(state.items.map(q=>q.id));const hist=new Set(state.history.map(h=>h.id));await commit({...state,items:[...state.items,...incoming.items.filter(q=>!known.has(q.id))],history:[...state.history,...incoming.history.filter(h=>h.id&&!hist.has(h.id))]},'تم استيراد النسخة الاحتياطية.')}catch(e){setError(e.message)}}
 async function login(e){e.preventDefault();if(!supabase)return;setLoginBusy(true);setError('');try{const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;setNotice('تحقق من بريدك وافتح رابط تسجيل الدخول.')}catch(e){setError(e.message)}finally{setLoginBusy(false)}}
 async function logout(){if(quiz&&!confirm('سيتم إلغاء الاختبار الحالي. متابعة؟'))return;setQuiz(null);setResult(null);const {error}=await supabase.auth.signOut();if(error)setError(error.message)}
 const activeQuestion=quiz?.questions[quiz.index],selected=quiz?.answers[quiz.index];
 const listPage=['bank','retry','mastered','archived'].includes(page);
 const shown=state.items.filter(q=>(page==='bank'||q.status===page)&&(filter==='all'||q.category===filter)&&(!query||norm([q.question,q.correct,q.wrong,q.category,q.pattern].join(' ')).includes(norm(query))));
 const stats=[['إجمالي الأسئلة',state.items.length,'▤'],['بانتظار المراجعة',counts.new+counts.retry,'↻'],['المراجعة النهائية',counts.mastered,'✓'],['الأرشيف',counts.archived,'▣']];
 return <div className="app">
  <aside className="sidebar">
   <div className="brand"><span className="brand-icon">✓</span><div><strong>أخطائي <small>AI</small></strong><span>تعلّم من أخطائك</span></div></div>
   <nav>{NAV.map(([id,icon,label])=><button type="button" key={id} className={'nav-item '+(page===id?'active':'')} onClick={()=>navigate(id)} disabled={busy||analyzing||uploading}><i>{icon}</i><span>{label}</span>{['retry','mastered','archived'].includes(id)&&<em>{fmt(counts[id])}</em>}</button>)}</nav>
   <div className="sidebar-foot"><span className="status-dot"></span>{user?'حساب سحابي':'وضع محلي'}<span>بياناتك الخاصة</span></div>
  </aside>
  <main>
   <header className="topbar"><div className="mobile-brand"><span className="brand-icon">✓</span> أخطائي AI</div><span className="breadcrumb">مساحة التعلم / {NAV.find(x=>x[0]===page)?.[2]}</span><div className="account">{user?<><span className="connection">● متصل</span><button className="ghost" disabled={busy||analyzing} onClick={logout}>خروج</button></>:<><span className="connection">● حفظ محلي</span>{supabase&&<button className="ghost" onClick={()=>setLoginOpen(v=>!v)}>تسجيل الدخول</button>}</>}</div></header>
   {loginOpen&&<section className="card account-card"><h2>تسجيل الدخول</h2><p className="muted">يسمح الحساب بمزامنة بنكك بين الأجهزة وتفعيل التحليل الذكي عند إعداد الخدمة.</p><form onSubmit={login} className="inline"><input type="email" value={email} required onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" dir="ltr"/><button className="primary" disabled={loginBusy}>{loginBusy?'جاري الإرسال…':'أرسل رابط الدخول'}</button></form></section>}
   {!ready&&<div className="alert">جاري تحميل البيانات…</div>}
   {cloudError&&<div className="alert error">تعذر تحميل بيانات الحساب: {cloudError}<button className="ghost" onClick={reloadCloud}>إعادة المحاولة</button></div>}
   {notice&&<div role="status" className="alert success">{notice}<button className="close" onClick={()=>setNotice('')} aria-label="إغلاق">×</button></div>}
   {error&&<div role="alert" className="alert error">{error}<button className="close" onClick={()=>setError('')} aria-label="إغلاق">×</button></div>}
   <fieldset className="workspace" disabled={!ready||busy||!!cloudError}>
   {page==='bank'&&<><section className="hero"><div><div className="hero-kicker">مذاكرة تتطور معك</div><h1>كل خطأ فرصة للتعلّم.</h1><p>حوّل أخطاءك إلى أسئلة شخصية وراجعها حتى تتجاوزها.</p><button className="white" onClick={()=>navigate('add')}>＋ إضافة سؤال جديد</button></div><div className="hero-mark">✓</div></section>
   <div className="stats">{stats.map(([label,n,icon])=><div key={label} className="stat"><span className="stat-icon">{icon}</span><span>{label}</span><strong>{fmt(n)}</strong></div>)}</div></>}
   {listPage&&<section className="card"><div className="section-head"><div><h1>{NAV.find(x=>x[0]===page)[2]}</h1><p className="muted">{page==='bank'?'جميع أسئلتك محفوظة هنا.':page==='mastered'?'الأسئلة المجابة بشكل صحيح؛ خارج الاختبارات العادية.':page==='retry'?'ركز على الأسئلة التي أخطأت فيها في الاختبارات.':'الأسئلة المؤرشفة لا تدخل الاختبارات العادية.'}</p></div>{page!=='bank'&&<button className="primary" disabled={!state.items.some(q=>q.status===page)} onClick={()=>{setSource(page);setQuizCategory('all');setCount(counts[page]);start(page,counts[page],'all')}}>اختبر هذه القائمة</button>}</div>
   <div className="toolbar"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث في أسئلتك..."/><select aria-label="التصنيف" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">كل المواد</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
   {!shown.length?<div className="empty"><div className="empty-icon">▤</div><h2>{query?'لم نجد نتائج':'القائمة فارغة'}</h2><p>{page==='bank'?'أضف أول خطأ لنبدأ في تحسين مستواك.':'ستظهر أسئلتك هنا بعد نقلها إلى هذه القائمة.'}</p>{page==='bank'&&!state.items.length&&<div className="inline"><button className="primary" onClick={()=>navigate('add')}>أضف سؤالًا</button><button className="secondary" onClick={()=>commit(addDemo(state),'تمت إضافة ثلاثة أمثلة تجريبية.')}>جرّب أمثلة جاهزة</button></div>}</div>:<div className="question-list">{shown.map(q=><article className="question-row" key={q.id}><div className="question-meta"><span className={'chip '+q.status}>{STATUS[q.status]}</span><span>{q.category}</span><span>{q.attempts?fmt(q.attempts)+' محاولة':''}</span>{q.mistakes>1&&<span className="chip retry">خطأ متكرر {fmt(q.mistakes)}</span>}</div><h3>{q.question}</h3><div className="answer-strip"><span className="wrong">✕ {q.wrong}</span><span className="right">✓ {q.correct}</span></div>{q.image&&<details><summary>صورة السؤال الأصلية</summary><img className="question-img" alt="صورة السؤال الأصلية" src={q.image}/></details>}<div className="row-actions"><button className="ghost" onClick={()=>edit(q)}>تعديل</button>{q.status==='archived'?<button className="ghost" onClick={()=>restoreItem(q)}>استرجاع</button>:<button className="ghost" onClick={()=>archive(q)}>أرشفة</button>}{q.status==='mastered'&&<button className="ghost" onClick={()=>returnToReview(q)}>أعد للمراجعة</button>}<button className="text-danger" onClick={()=>deleteItem(q)}>حذف</button></div></article>)}</div>}
   {page==='bank'&&<div className="bank-footer"><button className="secondary" onClick={exportData}>↓ تصدير نسخة احتياطية</button><label className="file-btn">↑ استيراد نسخة<input type="file" accept=".json,application/json" onChange={importData}/></label></div>}</section>}
   {page==='add'&&<section className="card form-card"><div className="section-head"><div><h1>{editing?'تعديل السؤال':'إضافة خطأ جديد'}</h1><p className="muted">أضف النص أو صورة السؤال ثم راجع الخيارات قبل الحفظ.</p></div><span className="chip new">{user?'تحليل AI عند إعداد الخدمة':'وضع محلي'}</span></div>
    <form onSubmit={submit}><label className="upload">{form.image?<img src={form.image} alt="معاينة السؤال"/>:<><span className="upload-icon">↥</span><strong>ارفع صورة السؤال</strong><small>JPG / PNG / WebP • حتى 8MB قبل الضغط</small></>}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={uploading||analyzing}/></label>{uploading&&<p className="muted">جاري تجهيز الصورة…</p>}{form.image&&<div className="inline"><button type="button" className="ghost" onClick={()=>update('image','')}>إزالة الصورة</button><label className="check"><input type="checkbox" checked={form.showImage} onChange={e=>update('showImage',e.target.checked)}/> إظهار الصورة في الاختبار (تأكد أنها لا تكشف الحل)</label></div>}
    <label>نص السؤال<textarea required={false} rows="3" value={form.question} onChange={e=>update('question',e.target.value)} placeholder="اكتب السؤال أو استخرج نصه عبر AI"/></label>
    <div className="form-grid"><label>إجابتك الخاطئة<input required value={form.wrong} onChange={e=>update('wrong',e.target.value)} placeholder="الإجابة التي اخترتها"/></label><label>الإجابة الصحيحة<input required value={form.correct} onChange={e=>update('correct',e.target.value)} placeholder="الإجابة المعتمدة للتصحيح"/></label></div>
    <div className="inline tool-row"><button type="button" className="primary" disabled={!user||analyzing||uploading} onClick={()=>suggest('ai')}>{analyzing?'جاري التحليل…':'✦ تحليل السؤال وتوليد الخيارات بالذكاء الاصطناعي'}</button><button type="button" className="secondary" disabled={analyzing||uploading} onClick={()=>suggest('local')}>اقتراح محلي</button></div>
    {!user&&<p className="muted small">التحليل الذكي وقراءة الصور يتطلبان حساب Supabase ووظيفة خلفية معدّة. يمكنك إدخال السؤال والخيارات يدويًا الآن.</p>}
    <div className="form-grid"><label>المادة أو التصنيف<input value={form.category} onChange={e=>update('category',e.target.value)} placeholder="رياضيات، إنجليزي، ..."/></label><label>نمط السؤال<input value={form.pattern} onChange={e=>update('pattern',e.target.value)} placeholder="مثل: مقارنة أو قواعد"/></label></div>
    <div className="options-preview"><h3>معاينة الخيارات</h3><p className="muted small">سيتم خلط ترتيب الخيارات في الاختبار. أضف خيارين خاطئين متقاربين إن رغبت.</p><div className="answer-strip"><span className="wrong">✕ {form.wrong||'الإجابة الخاطئة'}</span><span className="right">✓ {form.correct||'الإجابة الصحيحة'}</span></div><div className="form-grid">{[0,1].map(i=><label key={i}>خيار إضافي {i+1}<input value={form.extras[i]||''} onChange={e=>update('extras',form.extras.map((v,j)=>j===i?e.target.value:v))} placeholder="اختياري"/></label>)}</div></div>
    <label>تفسير الإجابة (اختياري)<textarea rows="2" value={form.explanation} onChange={e=>update('explanation',e.target.value)} placeholder="سبب الإجابة الصحيحة"/></label>
    {draftWarning&&<div className="alert warning"><p>{draftWarning}</p><label className="check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> راجعت السؤال والخيارات والتحليل وأعتمدها</label></div>}
    <div className="inline"><button className="primary" disabled={analyzing||uploading||!reviewed}>{editing?'حفظ التعديلات':'حفظ في بنك الأسئلة'}</button><button type="button" className="ghost" disabled={analyzing||uploading} onClick={()=>navigate('bank')}>إلغاء</button></div></form></section>}
   {page==='quiz'&&!quiz&&!result&&<section className="card quiz-setup"><h1>إنشاء اختبار جديد</h1><p className="muted">اختر الأسئلة المتاحة وحدد العدد المناسب لك.</p><label>مصدر الأسئلة<select value={source} onChange={e=>{setSource(e.target.value);setQuizCategory('all')}}><option value="active">الأسئلة النشطة (جديدة + تحتاج مراجعة)</option><option value="retry">إعادة الاختبار فقط</option><option value="mastered">المراجعة النهائية</option><option value="archived">الأرشيف</option><option value="all">كل الأسئلة (بما فيها الأرشيف)</option></select></label><label>المادة<select value={quizCategory} onChange={e=>setQuizCategory(e.target.value)}><option value="all">كل المواد</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><div className="count"><span>عدد الأسئلة</span><strong>{available?fmt(count):'٠'} <small>سؤال</small></strong><input aria-label="عدد الأسئلة" type="range" min="1" max={Math.max(1,available)} value={Math.min(count,Math.max(1,available))} disabled={available===0} onChange={e=>setCount(Number(e.target.value))}/><div className="range-label"><span>١</span><span>{fmt(available)} سؤال متاح</span></div><input aria-label="إدخال عدد الأسئلة" type="number" min="1" max={Math.max(1,available)} value={available?count:''} disabled={!available} onChange={e=>setCount(Math.max(1,Math.min(Number(e.target.value)||1,available)))}/></div><button className="primary full" disabled={!available} onClick={()=>start()}>ابدأ الاختبار</button></section>}
   {page==='quiz'&&quiz&&activeQuestion&&<section className="card quiz-card"><div className="section-head"><span className="chip new">السؤال {fmt(quiz.index+1)} من {fmt(quiz.questions.length)}</span><button className="ghost" onClick={()=>{if(confirm('إلغاء الاختبار دون حفظ الإجابات؟'))setQuiz(null)}}>إنهاء</button></div><div className="progress"><i style={{width:((quiz.index+1)/quiz.questions.length*100)+'%'}}/></div><span className="muted">{activeQuestion.category}</span><h1>{activeQuestion.question}</h1>{activeQuestion.showImage&&activeQuestion.image&&<img className="quiz-img" alt="صورة السؤال" src={activeQuestion.image}/>}<div className="options">{activeQuestion.options.map((v,i)=><button key={v} type="button" disabled={!!selected} className={'option '+(selected?(norm(v)===norm(activeQuestion.correct)?'good':selected.choice===v?'bad':''):'')} onClick={()=>answer(v)}><span>{'أبجد'[i]}</span>{v}</button>)}</div>{selected&&<><div className={'alert '+(selected.correct?'success':'error')}>{selected.correct?'✓ إجابة صحيحة':'✕ الإجابة الصحيحة: '+selected.correctAnswer}{selected.explanation&&<p>{selected.explanation}</p>}</div><button className="primary full" onClick={advance}>{quiz.index+1===quiz.questions.length?'عرض النتيجة وحفظها':'السؤال التالي ←'}</button></>}</section>}
   {page==='quiz'&&result&&<section className="card result"><div className="score-ring" style={{'--score':result.count/result.total*100+'%'}}><div><strong>{Math.round(result.count/result.total*100)}%</strong><span>{fmt(result.count)} من {fmt(result.total)}</span></div></div><h1>أكملت الاختبار!</h1><p className="muted">انتقلت الإجابات الصحيحة للمراجعة النهائية والخاطئة لإعادة الاختبار.</p><div className="inline center"><button className="primary" disabled={result.count===result.total} onClick={()=>{setResult(null);setQuiz(null);setSource('retry');setQuizCategory('all');setCount(Math.max(1,counts.retry))}}>إعادة اختبار الأخطاء</button><button className="secondary" onClick={()=>navigate('mastered')}>المراجعة النهائية</button><button className="ghost" onClick={()=>{setResult(null);setQuiz(null)}}>اختبار جديد</button></div><div className="result-review">{result.answers.map(a=><article className="question-row" key={a.id}><span className={'chip '+(a.correct?'mastered':'retry')}>{a.correct?'صحيح':'خطأ'}</span><h3>{a.question}</h3><div className="answer-strip"><span className={a.correct?'right':'wrong'}>{a.choice}</span>{!a.correct&&<span className="right">الصحيح: {a.correctAnswer}</span>}</div>{a.explanation&&<p className="muted">{a.explanation}</p>}{!a.correct&&state.items.some(q=>q.id===a.id&&q.status!=='archived')&&<button className="ghost" onClick={()=>archive(state.items.find(q=>q.id===a.id))}>أضف إلى الأرشيف</button>}</article>)}</div></section>}
   {page==='history'&&<section className="card"><h1>سجل الاختبارات</h1><p className="muted">راجع نتائجك السابقة وتصحيح الأسئلة.</p>{!state.history.length?<div className="empty">لا توجد اختبارات مكتملة بعد.</div>:state.history.map((h,i)=><details className="history" key={h.id||i}><summary><span><strong>{fmt(h.count)} من {fmt(h.total)} إجابة صحيحة</strong><small>{new Date(h.date).toString()==='Invalid Date'?h.date:new Date(h.date).toLocaleString('ar-SA')}</small></span><span className="chip new">{Math.round(h.count/h.total*100)}%</span></summary>{h.answers?.map(a=><div key={a.id} className="history-answer"><strong>{a.question}</strong><p className={a.correct?'right':'wrong'}>إجابتك: {a.choice}</p>{!a.correct&&<p className="right">الصحيح: {a.correctAnswer}</p>}</div>)}{!h.answers&&<p className="muted">نتيجة من النسخة القديمة دون تفاصيل الإجابات.</p>}</details>)}</section>}
   </fieldset>
   {!supabase&&<footer>نسخة محلية • يمكن تفعيل الذكاء الاصطناعي والمزامنة من إعدادات المشروع.</footer>}
  </main></div>
}
createRoot(document.getElementById('root')).render(<App/>);
