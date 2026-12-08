/* Role-specific portrait controller boards for the existing Couch Party relay. */
export function installFlagshipPhone({gameKey,send}) {
  const control=gameKey==='control';
  const $=id=>document.getElementById(id);
  const css=document.createElement('link');css.rel='stylesheet';
  css.href=new URL('./flagship-controller.css',import.meta.url).href;document.head.append(css);
  const root=document.createElement('div');root.className='flagship';
  root.setAttribute('aria-label',control?'Midnight Pier departmental controls':'Live on Air production desk');
  $('controls').append(root);
  let info=null,key='',timerNode=null;
  const box=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  function panel(role,title,description){
    const node=box('section','flag-board');
    node.append(box('span','role-badge',role.toUpperCase()),box('h3','',title));
    if(description)node.append(box('p','sub',description));
    root.append(node);
    return node;
  }
  function grid(parent){const g=box('div','flag-grid');parent.append(g);return g;}
  function action(parent,label,name,value,description,disabled=false,primary=false){
    const b=box('button',primary?'primary':'',label);b.type='button';
    if(description)b.append(box('small','',description));
    b.disabled=Boolean(disabled);
    b.addEventListener('click',()=>{
      if(!info||b.disabled)return;
      send({[gameKey]:{action:name,...(value===undefined?{}:{value})}});
      navigator.vibrate?.(17);
    });
    parent.append(b);return b;
  }
  function controlView(){
    const stat=box('div','flag-strip');stat.id='flag-stats';
    for(const [name,value] of [['Balance','$'+info.cash.toLocaleString()],['Power',info.power+'%'],['Guests',info.joy+'%']]){
      const c=box('div');c.append(box('span','',name),box('strong','',value));stat.append(c);
    }
    root.append(stat);
    const active=info.issues||[];
    const briefs=active.filter(issue=>issue.brief);
    const mine=active.filter(issue=>issue.mine);
    if(briefs.length){
      const p=panel('READ THIS OUT LOUD','You have the fix','Shout it to the department on the card. They cannot see it.');
      p.classList.add('flag-brief-board');
      for(const issue of briefs){
        const card=box('div','flag-brief');
        card.append(box('span','',issue.title),box('strong','','“'+issue.brief+'”'),
          box('small','','Tell '+issue.role.toUpperCase()+(issue.doers?.length&&!issue.mine?' ('+issue.doers.join(', ')+')':'')+(issue.mine?' (that is you)':'')));
        p.append(card);
      }
    }
    if(mine.length){
      const p=panel('YOUR EMERGENCIES','Pick the right fix','The procedure is on someone else’s phone. Ask before you tap: a wrong fix costs time.');
      for(const issue of mine){
        const task=box('div','flag-task');
        task.append(box('strong','',issue.title),
          box('span','','Step '+issue.stage+'/'+issue.total+' · ask '+(issue.holder==='you'?'yourself (it is on this phone)':issue.holder)+' for the fix'));
        const g=box('div','flag-options');
        (issue.options||[]).forEach((label,i)=>{
          const b=box('button','',label);b.type='button';
          b.addEventListener('click',()=>{send({control:{action:'resolve',issue:issue.id,choice:i}});navigator.vibrate?.(25);});
          g.append(b);
        });
        task.append(g);p.append(task);
      }
    }
    const waiting=active.filter(issue=>!issue.mine&&!issue.brief);
    if(waiting.length){
      const p=box('div','flag-waiting');
      for(const issue of waiting)p.append(box('span','',issue.title+' · '+issue.role+' is on it'));
      root.append(p);
    }
    if(!active.length)root.append(box('div','flag-message','No emergencies right now. Use the calm to build the business.'));
    for(const role of info.roles){
      const block=panel(role.name,role.name,role.description);
      const controls=grid(block);
      if(role.id==='ops'){
        action(controls,'OPEN EXTRA GATE','gate',undefined,'Reduce entrance congestion');
        action(controls,'HIRE STAFF','hire',undefined,'$170 · '+info.staff+' workers',info.cash<170||info.staff>=12);
        action(controls,'REDIRECT CROWD','reroute',undefined,'Remove 19 people from the queue');
      }
      if(role.id==='eng'){
        action(controls,'AUXILIARY POWER','grid',undefined,'$75 · Restore 23% power',info.cash<75,true);
        action(controls,'PREVENTIVE SERVICE','maintain',undefined,'$45 · Restore 11% power',info.cash<45);
      }
      if(role.id==='finance'){
        if(info.upgrade)action(controls,'BUILD '+info.upgrade.title,'upgrade',undefined,'$'+info.upgrade.cost,info.cash<info.upgrade.cost,true);
        else controls.append(box('div','flag-message','All three improvements built.'));
        action(controls,'EMERGENCY LOAN','loan',undefined,'+$500 · Hurts guest trust',info.loan);
      }
      if(role.id==='guest'){
        action(controls,'STAGE A LIVE SHOW','show',undefined,'$65 · Happiness +11',info.cash<65,true);
        action(controls,'FREE LEMONADE','soothe',undefined,'$35 · Happiness +7',info.cash<35);
      }
    }
  }
  const visualTitles=['Giraffe at city hall','Enormous traffic duck','The potato moon','Penguin procession','Sock storm','Pigeon press conference'];
  function choices(parent,caption,items,name,current){
    parent.append(box('p','flag-choose',caption));
    const g=grid(parent);
    items.forEach((label,i)=>action(g,(i===current?'● ':'○ ')+label,name,i,undefined,false,i===current));
  }
  function airView(){
    if(info.anchorNext)root.append(box('div','flag-anchor-next','🎙 '+info.anchorNext));
    if(info.roles.some(role=>role.id==='anchor')){
      const p=panel('ANCHOR · LIVE ON THE FLOOR',info.phase==='live'?'You are on air.':'Your moment is coming.','Speak aloud to the room, not to your phone. Treat every surprise as legitimate news.');
      p.append(box('div','flag-alert',info.phase==='live'?'Your job: tell the story as though you genuinely believe every word.':'During production, practice delivering the headline with complete confidence.'));
      if(info.phase==='live')action(grid(p),'PIVOT TO BREAKING UPDATE','rescue',undefined,'A gentle rescue if you get stuck',!info.canRescue,true);
    }
    for(const role of info.roles.filter(r=>r.id!=='anchor')){
      const p=panel(role.name,role.name,role.id==='editor'?'Choose the story, then rewrite it live.':
        role.id==='graphics'?'Control the evidence photo and the words viewers actually see.':
        role.id==='director'?'Cut cameras, hit breaking news, and schedule the least timely commercials.':
        'Write the next words the anchor must say with a straight face.');
      if(role.id==='editor'){
        if(info.phase==='prep')choices(p,'SELECT A TOP STORY',info.stories,'story',info.story);
        if(info.phase==='live')action(grid(p),'SEND A BREAKING UPDATE','twist',undefined,'Add one impossible new fact',!info.canTwist,true);
      }
      if(role.id==='graphics'&&['prep','live'].includes(info.phase)){
        choices(p,'PICK THE VISUAL EVIDENCE',visualTitles,'visual',info.visual);
        choices(p,'PICK THE LOWER THIRD',info.lowers,'lower',info.lower);
      }
      if(role.id==='director'&&['prep','live'].includes(info.phase)){
        const g=grid(p);
        action(g,'CUT THE CAMERA','cut',undefined,'Switch the broadcast framing',false,true);
        if(info.phase==='live'){
          action(g,'BREAKING NEWS','breaking',undefined,'Flash the urgent bulletin',!info.canBreak);
          action(g,'GO TO COMMERCIAL','ad',undefined,'One wildly inappropriate ad',!info.canAd);
        }else p.append(box('div','flag-message','Camera changes appear on the shared screen. Interruptions unlock when transmission starts.'));
      }
      if(role.id==='prompter'&&['prep','live'].includes(info.phase)){
        choices(p,'SEND A PROMPTER LINE',info.prompts,'prompt',info.prompt);
      }
    }
    if(info.phase==='reveal'){
      if(info.roles.some(r=>r.id!=='anchor')){
        const p=panel('PRODUCER PANEL','Did they sell the story?','Grade the anchors on confidence and inventiveness, not objective truth.');
        if(info.voted)p.append(box('div','flag-message','Your rating is in. Check the shared screen for the reveal.'));
        else {
          const v=box('div','flag-vote');
          [['1','Remarkably dubious'],['2','Mostly believable'],['3','Award-winning nonsense']].forEach(([n,t])=>{
            const b=box('button');b.append(box('b','',n),box('span','',t));
            b.addEventListener('click',()=>{send({air:{action:'vote',value:Number(n)}});navigator.vibrate?.(20);});
            v.append(b);
          });
          p.append(v);
        }
      }else root.append(box('div','flag-message','Presenters: enjoy the post-broadcast review. The crew is voting.'));
    }
  }
  function update(next){
    info=next;
    if(!info||typeof info!=='object')return;
    $('player').textContent=info.player||'Connected';
    $('status').textContent=(control?'PIER DEPARTMENT':'PNN PRODUCTION')+' · '+(info.roles||[]).map(r=>r.name).join(' / ');
    $('hint').textContent=info.hint||'Look at the shared screen for the next cue.';
    if(timerNode&&info.phase!=='lobby'&&info.phase!=='final')timerNode.textContent=Math.max(0,info.remaining)+'s REMAINING';
    const nextKey=JSON.stringify({
      phase:info.phase,round:info.round,roles:info.roles,issues:(info.issues||[]).map(x=>({...x,remaining:null})),
      staff:info.staff,level:info.level,upgrade:info.upgrade,loan:info.loan,
      // Preserve pressed buttons during fast-changing financial simulation ticks.
      afford:control?[info.cash>=35,info.cash>=45,info.cash>=65,info.cash>=75,
        info.cash>=170,info.cash>=(info.upgrade?.cost||Infinity)]:null,
      story:info.story,visual:info.visual,lower:info.lower,prompt:info.prompt,
      canTwist:info.canTwist,canBreak:info.canBreak,canAd:info.canAd,canRescue:info.canRescue,
      voted:info.voted,hint:info.hint,result:info.result,anchorNext:info.anchorNext
    });
    if(key===nextKey){
      const stats=root.querySelectorAll('#flag-stats strong');
      if(stats.length===3){
        stats[0].textContent=String.fromCharCode(36)+info.cash.toLocaleString();
        stats[1].textContent=info.power+'%';stats[2].textContent=info.joy+'%';
      }
      return;
    }
    key=nextKey;root.replaceChildren();
    const top=box('section','flag-top');
    top.append(box('span','flag-overline',control?'MIDNIGHT PIER / DEPARTMENT DESK':'PNN / LIVE PRODUCTION CONSOLE'));
    top.append(box('h2','',control?(info.phase==='running'?'Keep the pier running.':info.phase==='final'?'Your shift is complete.':'The pier opens soon.'):
      (info.phase==='live'?'YOU ARE LIVE.':info.phase==='prep'?'BUILD THE BROADCAST':info.phase==='reveal'?'THE BIG REVEAL':info.phase==='final'?'THAT’S A WRAP.':'The studio is waiting.')));
    const time=box('div','flag-time');time.append(box('span','',control?'SHIFT CLOCK':'BROADCAST '+info.round+' / '+(info.rounds||3)));
    timerNode=box('strong','',info.phase==='lobby'||info.phase==='final'?'':Math.max(0,info.remaining)+'s REMAINING');time.append(timerNode);top.append(time);
    top.append(box('p','',info.hint||'Watch the shared screen for updates.'));
    root.append(top);
    if(info.phase==='lobby'||info.phase==='final'){
      if(info.phase==='final'&&info.result){
        const r=box('div','flag-result');
        if(control)for(const [n,v] of [['Score',info.result.score.toLocaleString()],['Grade',info.result.grade],['You fixed',info.result.fixes],['You read out',info.result.reads]]){
          const c=box('div');c.append(box('span','',n),box('strong','',String(v)));r.append(c);
        }else for(const [n,v] of [['Season score',info.result.score],['Your best broadcast',info.result.best??'–']]){
          const c=box('div');c.append(box('span','',n),box('strong','',String(v)));r.append(c);
        }
        root.append(r);
      }
      const lobby=info.phase==='lobby';
      if(info.anchorNext)root.append(box('div','flag-anchor-next','🎙 '+info.anchorNext));
      root.append(box('div','flag-message',lobby?'Everyone on the couch ready? Anyone can start.':'The results are on the shared screen. Go again?'));
      const g=grid(root);g.classList.add('flag-single');
      action(g,lobby?(control?'START THE SHIFT':'ROLL THE OPENING TITLES'):'REMATCH',lobby?'start':'rematch',undefined,lobby?'Starts the game on the TV for everyone':'Same crew, new game',false,true);
      return;
    }
    if(control)controlView();else airView();
  }
  update(null);
  return {update};
}
