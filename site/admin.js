(() => {
  'use strict';
  const api = {'https://wizardshowdown.com':'https://ws.wizardshowdown.com',
    'http://127.0.0.1:8050':'http://127.0.0.1:8787','http://localhost:8050':'http://localhost:8787'}[location.origin];
  if (window.top !== window || !api) return;
  const $ = s => document.querySelector(s);
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent=text;
    if (cls) node.className=cls;
    return node;
  };
  const box = cls => el('div',null,cls);
  const button = (text, onclick, cls) => Object.assign(el('button',text,cls),{onclick});
  const number = n => (n || 0).toLocaleString('en-US');
  const duration = ms => {
    const s=Math.round(ms/1000);
    return ms == null ? '—' : s<60 ? s+'s' : Math.floor(s/60)+'m '+s%60+'s';
  };
  const percent = v => v == null ? '—' : Math.round(v)+'%';
  const speed = v => v == null ? '—' : (v/1000).toFixed(2)+'s';
  const date = (s,short=false) => !s ? 'Unknown' : new Date(s*1000).toLocaleString('en-US',
    {timeZone:'UTC',month:'short',day:'numeric',...short?{}:{year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}});
  const content=$('#content'), search=$('input[type=search]');
  let identity, role, tab='overview', page=0, metric='visits', serial=0, timer;
  function notice(text='') { $('#notice').textContent=text; $('#notice').hidden=!text; }
  function lock(text) {
    serial++; identity=null; clearTimeout(timer);
    $('#app').hidden=true; content.replaceChildren(); $('nav').replaceChildren();
    $('#role').textContent=''; search.value=''; notice(text);
  }
  async function request(route, body={}) {
    const res=await fetch(api+'/v1/'+route,{method:'POST', cache:'no-store',credentials:'include',
      redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,...identity})});
    const data=await res.json();
    if (!res.ok) {
      if (res.status===401 || (res.status===403 && route!=='moderate')) lock('Sign in with an authorized account from My profile.');
      throw Error(data.error || 'Request failed.');
    }
    return data;
  }
  function table(headers, rows) {
    const wrap=box('scroll'), t=el('table'), head=el('tr');
    headers.forEach(h=>head.append(el('th',h))); t.append(head);
    rows.forEach(row=>{
      const tr=el('tr');
      row.forEach(x=>{const td=el('td'); td.append(x); tr.append(td);});
      t.append(tr);
    });
    wrap.append(t);
    if (!rows.length) wrap.append(el('p','No records to show yet.','small'));
    return wrap;
  }
  function panel(name,caption) {
    const c=box('card'); c.append(el('h2',name));
    if (caption) c.append(el('p',caption,'small'));
    return c;
  }
  function wizard(r) {
    const wrap=box('profile');
    if (/^(fire|water|earth|air|arcane|death)$/.test(r.book))
      wrap.append(Object.assign(el('img'),{src:'/site/'+r.book+'.png',alt:r.book}));
    wrap.append(el('b',r.name || 'Anonymous'));
    if (r.role) wrap.append(el('small',r.role));
    if (r.online) wrap.append(el('small','Online'));
    return wrap;
  }
  function bars(node, data) {
    const total=Object.values(data).reduce((n,x)=>n+(x||0),0);
    if (!total) { node.append(el('p','No activity in this period.','small')); return; }
    Object.entries(data).sort((a,b)=>b[1]-a[1]).forEach(([label,value])=>{
      const line=box('line');
      line.append(el('span',label),el('span',number(value)+' · '+percent(value*100/total)));
      const progress=Object.assign(el('progress'),{max:total,value:value || 0});
      progress.setAttribute('aria-label',label); node.append(line,progress);
    });
  }
  function overview(data) {
    const {daily,summary:s}=data;
    const metrics={visits:'Visits',views:'Page views',downloads:'Download clicks',plays:'Play clicks',signups:'Registrations'};
    const totals=Object.fromEntries(Object.keys(metrics).map(key=>[key,daily.reduce((n,d)=>n+d[key],0)]));
    const hint={visits:totals.visits?duration(s.visible/totals.visits)+' avg. visible':'No visits yet',
      views:percent(s.depth)+' avg. scroll',downloads:number(s.linked)+' named downloaders',
      plays:speed(s.load)+' avg. page load',signups:number(s.accounts)+' total accounts'};
    const kpis=box('kpis'), first=box('grid'), second=box('grid'), third=box('grid');
    for(const key in metrics) {
      const b=button('',()=>{metric=key; overview(data);});
      b.append(el('span',metrics[key]),el('strong',number(totals[key])),el('small',hint[key]));
      b.setAttribute('aria-pressed',metric===key); kpis.append(b);
    }
    const plot=panel(metrics[metric]+' by day'), chart=box('chart'), labels=box('split');
    const peak=Math.max(...daily.map(d=>d[metric])), cursor=el('p','','small');
    function highlight(d) {cursor.textContent=date(d.day,true)+' UTC   ·   '+number(d[metric])+' '+metrics[metric].toLowerCase()+'   /   Peak '+number(peak);}
    highlight(daily.at(-1));
    daily.forEach(d=>{
      const b=button('',()=>highlight(d));
      b.onfocus=b.onmouseenter=b.onclick;
      b.title=date(d.day,true)+' · '+number(d[metric]); b.setAttribute('aria-label',b.title);
      const bar=Object.assign(el('meter'),{max:peak||1,value:d[metric]});
      b.append(bar); chart.append(b);
    });
    labels.append(el('span',date(daily[0].day,true)),el('span',peak?'Daily high '+number(peak):'No events yet'),el('span','Today'));
    plot.append(cursor,chart,labels);
    const sources=panel('Visit sources','First page in the selected period');
    bars(sources,data.sources); first.append(plot,sources);
    const pages=panel('Pages','Average visible time, maximum scroll depth and load time per page view');
    pages.append(table(['Page','Views','Visible','Scroll','Load','Clicks'],data.pages.map(r=>
      [r.path,number(r.views),duration(r.visible),percent(r.depth),speed(r.load),number(r.downloads)])));
    const recent=panel('Recent registrations','Game and website accounts');
    for (const r of data.recent) {
      const line=box('line'); line.append(wizard(r),el('time',date(r.registered)));recent.append(line);
    }
    if (!data.recent.length) recent.append(el('p','No registrations in this period.','small'));
    recent.append(button('All players →',()=>navigate('players')));
    second.append(pages,recent);
    const downloads=panel('Launcher downloads','Clicks by platform. Installation completion is unknown.');
    bars(downloads,{Windows:s.windows,macOS:s.mac,Linux:s.linux});
    const about=panel('About these numbers');
    about.append(el('p','Visits include people who opted in. One visit groups pages in the same tab until 30 minutes of inactivity. Scroll excludes pages that fit on screen.','small'),
      button('View visits →',()=>navigate('visits')));
    third.append(downloads,about); content.replaceChildren(kpis,first,second,third);
  }
  function previewAccess(row) {
    const allow=!row.preview, text=allow?'Grant preview':'Revoke preview';
    const control=button(text,async()=>{
      if(!confirm(text+' for '+row.name+'?'))return;
      control.disabled=true;
      try {
        await request('preview_access',{target:row.target,username:row.name,allow});
        if(tab==='players')await load();
      } catch(e){notice(e.message);control.disabled=false;}
    });
    return control;
  }
  function list(data) {
    const players=tab==='players', clicks=tab==='downloads';
    const wrap=panel(players?number(data.total)+(data.total===1?' player':' players'):clicks?'Download activity':'Visit history',
      players?'All accounts · Online match totals · Unknown dates were never recorded':
      'Expand a visit for its page history. Only visitors who shared their wizard name are identified.');
    const events=r=>[['windows','Windows'],['mac','macOS'],['linux','Linux'],['plays','Play']]
      .filter(([k])=>r[k]).map(([k,label])=>label+' × '+r[k]).join(' · ');
    if (players) wrap.append(table(['Wizard','Level','Games','Wins','Registered','Last login','Downloads','Playtest',''],
      data.rows.map(r=>[wizard(r),r.level,r.games,r.wins,date(r.registered),date(r.last_login),number(r.downloads),previewAccess(r),
        r.role==='founder'||r.role==='analyst'?'':button('Manage',()=>navigate('moderation',r.name))])));
    else {
      if (!data.rows.length) wrap.append(el('p','No visits match these filters.','small'));
      for (const r of data.rows) {
        const details=el('details'), summary=el('summary');
        summary.append(el('b',r.name || 'Anonymous'),date(r.started)+'  ·  '+r.pages+(r.pages===1?' page  ·  ':' pages  ·  ')+duration(r.visible)+' visible  ',
          el('span',events(r),'accent'));
        details.append(summary,table(['Page','Source','Visible','Scroll','Load','Clicks'],r.steps.map(step=>
          [step.path,step.source,duration(step.visible),percent(step.depth),speed(step.load),events(step)||'—'])));
        if(r.pages>r.steps.length) details.append(el('small','First 100 pages shown'));
        wrap.append(details);
      }
    }
    const pager=box('pager');
    pager.append(el('span','Page '+(page+1)),Object.assign(button('Previous',()=>{page--;load();}),{disabled:page===0}),
      Object.assign(button('Next',()=>{page++;load();}),{disabled:!data.more}));
    content.replaceChildren(wrap,pager);
  }
  function moderation(initial) {
    const c=panel('Chat moderation','Find a player by exact wizard name. Mutes apply across devices and expire automatically.');
    c.id='moderate';
    const row=box('row'), input=Object.assign(el('input'),{placeholder:'Wizard name',maxLength:12,value:initial});
    input.setAttribute('aria-label','Exact wizard name');
    const feedback=el('p'), detail=box(''); feedback.id='feedback'; feedback.role='status';
    let target, pending=false;
    async function action(kind='lookup',duration=0,label='') {
      if (pending || !input.value.trim()) return;
      const body={username:input.value.trim(),action:kind};
      if (kind!=='lookup') {
        if (!target || !confirm(label+'?')) return;
        Object.assign(body,{target:target.target,revision:target.revision,duration});
      }
      pending=true; input.disabled=true; detail.replaceChildren(); feedback.textContent='Checking…';
      try {
        target=await request('moderate',body);
        input.value=target.username;
        feedback.textContent=target.username+' · '+(target.muted||target.banned||(target.restricted?'Restricted':'Chat enabled'));
        if (target.moderator) detail.append(el('p','Moderator','accent'));
        if (!target.muted&&!target.banned&&!target.restricted) {
          const options=box('row');
          for(const [seconds,text] of [[300,'5 min'],[900,'15 min'],[3600,'1 hour'],[86400,'24 hours']])
            options.append(button(text,()=>action('mute',seconds,'Mute '+target.username+' for '+text)));
          detail.append(el('p','Mute chat for'),options);
        } else if (target.muted && role!=='moderator') {
          detail.append(button('Unmute',()=>action('unmute',0,'Unmute '+target.username)));
        }
        if (role==='founder' && (target.moderator || (!target.muted&&!target.banned))) {
          const verb=target.moderator?'Remove moderator':'Make moderator';
          detail.append(el('p','Moderators can issue temporary mutes up to 24 hours. Linked Discord accounts receive a cosmetic role.','small'),
            button(verb,()=>action(target.moderator?'demote':'promote',0,verb+' · '+target.username),'action'));
        }
      } catch(e) { feedback.textContent=e.message; }
      finally {pending=false;input.disabled=false;}
    }
    input.oninput=()=>{target=null;detail.replaceChildren();feedback.textContent='';};
    input.onkeydown=e=>{if(e.key==='Enter')action();};
    row.append(input,button('Find',()=>action()));c.append(row,feedback,detail);
    content.replaceChildren(c);if(initial)action();
  }
  async function launcherSettings(id) {
    try {
      const data=await request('staff',{action:'get_launcher'});
      if (id!==serial) return;
      const card=box('panel launcher-policy');
      const minimum=data.minimum;
      card.append(el('small','DESKTOP LAUNCHER'),el('h2','Version '+data.version),
        el('p',minimum?'Players need version '+minimum+' or newer to start a game.':'Optional update. Players can choose Later and keep playing.'),
        el('p','A critical update blocks new Live and Preview launches until players update. Games in progress can finish. This control works with launchers 0.1.9 and newer.','small'));
      const actions=box('row');
      function choice(required) {
        const label=required?'Require '+data.version:'Make updates optional';
        const msg=required?'Require launcher '+data.version+' before players can start Live or Preview?':'Remove the minimum launcher version for all players?';
        return button(label,async()=>{
          if(id!==serial || !window.confirm(msg)) return;
          for (const b of actions.children) b.disabled=true;
          try {
            await request('staff',{action:'set_launcher',required,version:data.version,revision:data.revision});
            if(id===serial) await load();
          } catch (e) {
            if(id===serial) notice(e.message+' Refresh to check the current setting.');
          }
        });
      }
      if(minimum!==data.version) actions.append(choice(true));
      if(minimum) actions.append(choice(false));
      card.append(actions);content.append(card);
    } catch(e) {if(id===serial) notice(e.message);}
  }
  async function load(initial='') {
    const id=++serial;clearTimeout(timer);notice();content.replaceChildren();
    const limited=tab==='moderation'||tab==='launcher', overviewMode=tab==='overview';
    $('#range').hidden=limited;$('#filters').hidden=limited||overviewMode;
    $('#sort').hidden=tab!=='players';
    $('#note').textContent=limited?'All moderation actions are recorded.':'Times in UTC · Today is partial · Website metrics reflect opt-in traffic only.';
    if (tab==='launcher') {
      $('#note').textContent='Only founders can change launcher requirements. Changes are recorded.';
      return launcherSettings(id);
    }
    if (limited) return moderation(initial);
    try {
      notice('Loading…');
      const data=await request('insights',{tab,page,search:search.value,days:Number($('#days').value),sort:$('#sort').value});
      if (id!==serial) return;
      notice(); if(overviewMode) overview(data); else list(data);
    } catch(e) {if (id===serial) notice(e.message);}
  }
  function navigate(key,initial='') {
    tab=key;page=0;search.value='';
    for (const b of $('nav').children) b.setAttribute('aria-pressed',b.dataset.id===key);
    load(initial);
  }
  async function open() {
    const id=++serial;
    try {
      const account=await request('staff');
      if (id!==serial || document.hidden) return;
      role=account.role;identity={expected_player:account.player,expected_session:account.generation};
      $('#role').textContent=role;$('#title').textContent=role==='moderator'?'Moderation':'Studio dashboard';
      const sections=role==='moderator'?{}:{overview:'Overview',visits:'Visits',downloads:'Downloads',players:'Players'};
      sections.moderation='Moderation';
      if(role==='founder') sections.launcher='Launcher';
      $('nav').replaceChildren();
      for(const [key,title] of Object.entries(sections)){
        const b=button(title,()=>navigate(key));b.dataset.id=key;$('nav').append(b);
      }
      $('#app').hidden=false;navigate(Object.hasOwn(sections,tab)?tab:Object.keys(sections)[0]);
    } catch(e) {if(id===serial) lock('Unable to open dashboard. Refresh to retry.');}
  }
  search.oninput=()=>{page=0;clearTimeout(timer);timer=setTimeout(()=>load(),250);};
  $('#sort').onchange=$('#days').onchange=()=>{page=0;load();};
  $('#refresh').onclick=()=>load();
  document.addEventListener('visibilitychange',()=>document.hidden?lock('Checking access…'):open());
  addEventListener('pagehide',()=>lock('Checking access…'));
  addEventListener('pageshow',e=>{if(e.persisted)open();});
  open();
})();
