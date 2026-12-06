'use strict';
/* CONTROL ROOM — host-authoritative simulation. No network state is trusted from a phone. */
(() => {
  const $ = id => document.getElementById(id);
  const roles = [
    {id:'ops', name:'Operations', description:'Manage the gate, staff and guest flow.'},
    {id:'eng', name:'Engineering', description:'Keep the lights on and repair everything.'},
    {id:'finance', name:'Finance', description:'Expand the pier, balance the books.'},
    {id:'guest', name:'Guest Experience', description:'Keep the crowd smiling, even during catastrophe.'},
  ];
  const events = [
    {title:'THE FERRIS WHEEL HAS OPINIONS',text:'The wheel has stopped midair, and the passengers are rating the experience.',zone:0,tasks:[['ops','Clear the landing'],['eng','Reset the motor'],['guest','Calm the passengers']],damage:{joy:7,power:9},time:85},
    {title:'COASTER POWER SURGE',text:'The skyline coaster accidentally borrowed every watt on the pier.',zone:1,tasks:[['eng','Isolate the circuit'],['finance','Authorize spare parts'],['eng','Replace the relay']],damage:{power:17,joy:3},time:87},
    {title:'SPLASH POINT GETS CREATIVE',text:'The water ride is delivering guests to the souvenir shop instead of the exit.',zone:2,tasks:[['ops','Redirect the queue'],['eng','Repair the gate'],['guest','Hand out apologies']],damage:{queue:16,joy:5},time:85},
    {title:'PIGEON UNION WALKOUT',text:'The pier pigeons have occupied the snack bar and demand better crumbs.',zone:0,tasks:[['guest','Distract the pigeons'],['ops','Dispatch cleanup']],damage:{joy:5,queue:13},time:72},
    {title:'MYSTERY SMOKE ON THE COASTER',text:'The fog machine is having an identity crisis. Nobody knows who installed it.',zone:1,tasks:[['eng','Cut the fog machine'],['ops','Reopen the platform']],damage:{joy:6,power:6},time:78},
    {title:'GUESTS HAVE FORMED A PARADE',text:'A spontaneous parade has blocked the entire entrance. Nobody knows its purpose.',zone:2,tasks:[['ops','Create a parade route'],['guest','Turn it into a festival']],damage:{queue:22},time:76},
    {title:'THE LIGHTHOUSE IS DISCO NOW',text:'The emergency beacon is cycling through nightclub settings. Boats are concerned.',zone:2,tasks:[['finance','Approve backup bulbs'],['eng','Retune the beacon']],damage:{power:9,joy:4},time:74},
    {title:'A POPCORN-BASED ECONOMY',text:'Guests will only accept popcorn as currency. The registers have stopped making sense.',zone:0,tasks:[['finance','Restore cash registers'],['guest','Negotiate with guests']],damage:{joy:4,queue:9},time:76},
    {title:'SOUVENIR SHOP MELTDOWN',text:'Every plush seagull is mysteriously singing the same song.',zone:1,tasks:[['guest','Recall plush seagulls'],['eng','Disconnect the speakers']],damage:{joy:6,power:4},time:81},
  ];
  const actionRoles = {
    gate:'ops',hire:'ops',reroute:'ops',
    grid:'eng',maintain:'eng',
    upgrade:'finance',loan:'finance',
    show:'guest',soothe:'guest',
  };
  const costs = [440,650,920];
  const upgrades = ['MORE RIDE CAPACITY','HIGH-EFFICIENCY GENERATOR','EXPRESS WALKWAYS'];
  const debug = new URLSearchParams(location.search).get('test') === '1';
  const duration = debug ? 90 : 540;
  let state, seq = 0, lastTick = performance.now(), refreshAt = 0;
  let players = [], recentIds = [], actionsAt = new Map();

  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const clean = str => String(str).replace(/[<>&"']/g, '');
  const roleList = (idx, count) => {
    if (count === 1) return ['ops','eng','finance','guest'];
    if (count === 2) return idx === 0 ? ['ops','finance'] : ['eng','guest'];
    if (count === 3) return idx === 2 ? ['finance','guest'] : [roles[idx].id];
    return [roles[idx % 4].id];
  };
  function getRoster() {
    const sampled = window.couchJoinstick?.sample() || [];
    const seen = new Set();
    return sampled.filter(p => !seen.has(p.index) && seen.add(p.index))
      .sort((a,b) => a.index-b.index)
      .map((p,i,all) => ({id:p.index,name:window.couchJoinstick?.label(p.index) || 'Phone '+(i+1),roles:roleList(i,all.length)}));
  }
  function fresh() {
    return {phase:'lobby',time:duration,bank:1200,joy:85,power:90,queue:24,staff:4,level:0,
      resolved:0,failed:0,total:0,earnings:0,incidents:[],upgrades:[false,false,false],
      news:'All systems nominal. Somehow.',nextIncident:12,incidentNo:0,loan:false,boost:0,
      lastPositive:'The pier has been handed to an inexplicably inexperienced management team.',log:[],score:0};
  }
  state = fresh();
  function note(line) {
    state.news = line;
    state.log.unshift(line);
    state.log.length = Math.min(state.log.length,8);
  }
  function start() {
    state = fresh();
    state.phase = 'running';
    state.level = 1;
    state.log = [];
    actionsAt.clear();
    lastTick = performance.now();
    $('start-overlay').hidden = true;
    $('end-overlay').hidden = true;
    note('The gates are open. Please do not touch the suspicious electrical panel.');
    render();
  }
  function finish() {
    state.phase='final';
    const score=Math.max(0,Math.round(state.earnings*.25+state.bank*.2+state.joy*15+state.resolved*180-state.failed*300));
    state.score=score;
    $('ending').textContent = state.joy < 30 ? 'A memorable disaster.' : state.failed > 6 ? 'Barely holding together.' : state.joy > 72 ? 'An unlikely triumph.' : 'The pier survived.';
    $('summary').textContent = 'Final park score: '+score.toLocaleString()+' · '+money(state.bank)+' in the bank · '+state.resolved+' emergencies solved · '+state.failed+' escaped your control. '+(state.joy>=70?'The guests might even come back.':'The guests have several notes.');
    $('end-overlay').hidden=false;
    note('Shift complete. '+state.resolved+' emergencies handled. Time for a very long nap.');
  }
  function incident() {
    if (state.incidents.length >= 3) return;
    const pool=events.map((_,i)=>i).filter(i=>!recentIds.includes(i));
    const id=pool[Math.floor(Math.random()*pool.length)] ?? 0;
    recentIds.push(id); if (recentIds.length>4) recentIds.shift();
    const event=events[id], issue={...event,id:++seq,stage:0,remaining:event.time,initial:event.time};
    state.incidents.push(issue);
    state.total++;
    state.power=clamp(state.power-(event.damage.power||0),0,100);
    state.joy=clamp(state.joy-(event.damage.joy||0),0,100);
    state.queue=clamp(state.queue+(event.damage.queue||0),0,160);
    note('URGENT: '+event.title);
    sound('alarm');
  }
  function resolveIssue(index,issueId) {
    const issue=state.incidents.find(e=>e.id === issueId);
    if (!issue) return;
    const step=issue.tasks[issue.stage];
    if (!players.find(p=>p.id===index)?.roles.includes(step[0])) return;
    issue.stage++;
    sound('tap');
    if(issue.stage===issue.tasks.length) {
      state.incidents=state.incidents.filter(e=>e!==issue);
      state.bank+=130+Math.round(issue.remaining)*2;
      state.resolved++;
      state.joy=clamp(state.joy+5,0,100);
      note('FIXED: '+issue.title+' · crews earned an emergency bonus.');
      sound('win');
    } else note('HANDOFF: '+issue.title+' → '+roles.find(r=>r.id===issue.tasks[issue.stage][0]).name.toUpperCase());
  }
  function act(index,data) {
    if (state.phase!=='running' || !data || typeof data!=='object') return;
    const me=players.find(p=>p.id===index); if (!me) return;
    const now=performance.now();
    if (now-(actionsAt.get(index)||0)<300) return;
    if(data.action==='resolve') {
      if(!Number.isSafeInteger(data.issue)) return;
      actionsAt.set(index,now); resolveIssue(index,data.issue);render();return;
    }
    const action=String(data.action||'');
    if(!Object.hasOwn(actionRoles,action)||!me.roles.includes(actionRoles[action])) return;
    let message='';
    switch(action) {
      case 'gate':
        if (state.queue>=5){state.queue=clamp(state.queue-14,0,160);state.joy=clamp(state.joy+2,0,100);message='Operations opened another entry lane.';}break;
      case 'hire':
        if(state.bank>=170 && state.staff<12){state.bank-=170;state.staff++;message='A new seasonal worker joined the chaos.';}break;
      case 'reroute':
        if(state.queue>=8){state.queue=clamp(state.queue-19,0,160);state.joy=clamp(state.joy+1,0,100);message='Operations redirected the guest line.';}break;
      case 'grid':
        if(state.bank>=75){state.bank-=75;state.power=clamp(state.power+23,0,100);message='Engineering brought the auxiliary generator online.';}break;
      case 'maintain':
        if(state.bank>=45){state.bank-=45;state.power=clamp(state.power+11,0,100);state.joy=clamp(state.joy+1,0,100);message='Routine maintenance headed off a future breakdown.';}break;
      case 'upgrade':
        if(state.level>=1 && state.level<=3 && state.bank>=costs[state.level-1]){
          state.bank-=costs[state.level-1];
          state.upgrades[state.level-1]=true;message='UPGRADE BUILT: '+upgrades[state.level-1];state.level++;
        }break;
      case 'loan':
        if(!state.loan){state.loan=true;state.bank+=500;state.joy=clamp(state.joy-8,0,100);message='Finance approved a very suspicious emergency loan.';}break;
      case 'show':
        if(state.bank>=65){state.bank-=65;state.joy=clamp(state.joy+11,0,100);state.queue=clamp(state.queue+4,0,160);message='The surprise boardwalk show delighted the crowd.';}break;
      case 'soothe':
        if(state.bank>=35){state.bank-=35;state.joy=clamp(state.joy+7,0,100);message='Free lemonade successfully distracted angry guests.';}break;
    }
    if(message){actionsAt.set(index,now);note(message);sound('tap');render();}
  }
  function step(elapsed) {
    if(state.phase!=='running')return;
    state.time=Math.max(0,state.time-elapsed);
    const difficulty=1+(duration-state.time)/duration;
    const capacity=45+(state.upgrades[0]?25:0)+(state.upgrades[2]?22:0);
    const actualGuests=Math.max(0,Math.min(capacity,state.queue+12));
    const earning=Math.round((4+actualGuests*.36+(state.upgrades[0]?5:0))*clamp(state.power/100,.25,1)*clamp(state.joy/100,.3,1));
    state.bank+=earning*elapsed;
    state.earnings+=earning*elapsed;
    state.queue=clamp(state.queue+(2.4*difficulty-state.staff*.24-(state.upgrades[2]?1.6:0))*elapsed,0,160);
    state.power=clamp(state.power-(.7*difficulty-(state.upgrades[1]?.32:0))*elapsed,0,100);
    state.joy=clamp(state.joy+(.04-(state.queue>capacity?.5:0)-(state.power<25?.7:0)-state.incidents.length*.16)*elapsed,0,100);
    if(state.time <= duration-state.nextIncident) {
      incident();
      state.nextIncident+=Math.max(17,31-8*(duration-state.time)/duration);
    }
    for (const issue of [...state.incidents]) {
      issue.remaining-=elapsed;
      if(issue.remaining<=0){
        state.incidents=state.incidents.filter(e=>e!==issue);
        state.failed++;
        state.joy=clamp(state.joy-9,0,100);
        state.bank=Math.max(0,state.bank-100);
        note('UNRESOLVED: '+issue.title+'. The reviews are brutal.');
        sound('alarm');
      }
    }
    if(state.bank<=0) state.joy=clamp(state.joy-.18*elapsed,0,100);
    if(state.joy<10){finish();return;}
    if(state.time<=0)finish();
  }
  let audio;
  function sound(type) {
    try{
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume();
      const f={tap:410,win:620,alarm:220}[type];const o=audio.createOscillator(),g=audio.createGain();
      o.type=type==='alarm'?'sawtooth':'sine';o.frequency.setValueAtTime(f,audio.currentTime);
      if(type==='win')o.frequency.exponentialRampToValueAtTime(960,audio.currentTime+.16);
      g.gain.setValueAtTime(.0001,audio.currentTime);g.gain.exponentialRampToValueAtTime(.025,audio.currentTime+.015);
      g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.22);o.connect(g).connect(audio.destination);
      o.start();o.stop(audio.currentTime+.24);
    }catch{}
  }
  function describe(){
    const byPlayer={};
    for(const p of players)byPlayer[p.id]={
      phase:state.phase,player:p.name,roles:p.roles.map(id=>roles.find(r=>r.id===id)),
      cash:Math.round(state.bank),power:Math.round(state.power),joy:Math.round(state.joy),
      queue:Math.round(state.queue),staff:state.staff,level:state.level,
      upgrade:state.level<=3?{title:upgrades[state.level-1],cost:costs[state.level-1]}:null,
      loan:state.loan,remaining:Math.ceil(state.time),
      issues:state.incidents.map(e=>({id:e.id,title:e.title,remaining:Math.ceil(e.remaining),
        stage:e.stage+1,total:e.tasks.length,role:e.tasks[e.stage][0],verb:e.tasks[e.stage][1],mine:p.roles.includes(e.tasks[e.stage][0])})),
      hint:state.news,
    };
    return byPlayer;
  }
  function render(){
    const time=Math.ceil(state.time);
    $('clock').textContent=String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0');
    $('phase-pill').textContent=state.phase==='lobby'?'PRE-SHIFT BRIEFING':state.phase==='final'?'SHIFT COMPLETE':'THE PIER IS OPEN';
    $('money').textContent=money(state.bank);
    $('income').textContent=state.phase==='running'?'Guests are funding the operation':'Open the gates to earn revenue';
    $('joy').textContent=Math.round(state.joy)+'%';$('joy-bar').style.width=state.joy+'%';
    $('power').textContent=Math.round(state.power)+'%';$('power-bar').style.width=state.power+'%';
    $('queue').textContent=Math.round(state.queue);
    $('capacity').textContent='Comfortable capacity: '+(45+(state.upgrades[0]?25:0)+(state.upgrades[2]?22:0));
    $('reputation').textContent=state.joy>=85?'A':state.joy>=70?'B':state.joy>=50?'C':state.joy>=30?'D':'F';
    $('incidents-count').textContent=state.resolved+' incidents resolved';
    $('staff').textContent=state.staff+' STAFF ON DUTY';
    $('level').textContent='LEVEL '+String(state.level||1).padStart(2,'0');
    $('ticker').textContent=state.news;
    $('alert-count').textContent=state.incidents.length?state.incidents.length+' ACTIVE':'ALL CLEAR';
    document.body.dataset.failure=String(state.incidents.length>0);
    for(let i=0;i<3;i++)$('zone-'+i).classList.toggle('alert',state.incidents.some(e=>e.zone===i));
    const issueHtml=state.incidents.map(issue=>{
      const task=issue.tasks[issue.stage];
      return '<article class="issue"><h3>'+clean(issue.title)+'</h3><p>'+clean(issue.text)+'</p><p class="resolve">STEP '+(issue.stage+1)+'/'+issue.tasks.length+': '+clean(task[1])+' · '+clean(roles.find(r=>r.id===task[0]).name)+'</p><p class="urgency">RECOVERY WINDOW '+Math.ceil(issue.remaining)+'s</p></article>';
    }).join('');
    $('issues').innerHTML=issueHtml||'<div class="empty"><strong>No active emergencies</strong><p>Enjoy the silence. It won\'t last.</p></div>';
    $('roster').innerHTML=players.length?players.map(p=>'<div class="role"><span>'+p.roles.map(r=>clean(roles.find(x=>x.id===r).name)).join(' / ')+'</span><strong>'+clean(p.name)+'</strong></div>').join(''):'<div class="empty"><p>Connect phones from the Couch Party lobby to assign departments.</p></div>';
    $('log').replaceChildren(...(state.log.length?state.log:['The pier is preparing to open.']).map(line=>{const li=document.createElement('li');li.textContent=line;return li}));
    $('players-ready').textContent=players.length+' phone'+(players.length===1?'':'s')+' connected · '+(players.length?'Roles assigned automatically.':'Start a room in the lobby first.');
  }
  function tick(now){
    const delta=Math.min(2,(now-lastTick)/1000);lastTick=now;
    const nextRoster=getRoster();
    if(JSON.stringify(nextRoster)!==JSON.stringify(players))players=nextRoster;
    if(state.phase==='running')step(delta);
    if(now-refreshAt>250){render();refreshAt=now;}
    requestAnimationFrame(tick);
  }
  $('start').addEventListener('click',start);
  $('again').addEventListener('click',start);
  $('fullscreen').addEventListener('click',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());
  window.couchJoinstick?.describe(describe);
  window.couchJoinstick?.onStudioMessage((index,packet)=>act(index,packet));
  render();
  requestAnimationFrame(tick);
})();
