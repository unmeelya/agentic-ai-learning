<script>
/* =====================================================================
   ACT 2 · Agents on the dev team
   ===================================================================== */

/* ---------- shared: the three agents' anatomy (used in Ch6 and the finale) ---------- */
const AGENTS={
  store:{name:'Store helper',act:'Act 1',
    Trigger:'A customer types in the shop chat.',
    Context:'Store rules prompt, the conversation, notes about the customer.',
    Tools:'check_inventory, get_today, store_hours, lookup_order, issue_refund',
    Loop:'Ask model, run tools, return results. Up to 8 steps.',
    'Human gate':'A manager approves refunds.',
    Output:'An answer in the chat, or a handoff to staff.',
    code:`SYSTEM = open("store_rules.md").read()
TOOLS = [check_inventory, get_today, store_hours,
         lookup_order, issue_refund]
NEEDS_APPROVAL = {"issue_refund"}
MAX_STEPS = 8

answer = run_agent(customer_message)   # the same loop from Chapter 2`},
  coding:{name:'Coding agent',act:'Act 2',
    Trigger:'A developer assigns a ticket, or types a task in the terminal.',
    Context:'The repo, the approved design, rules in CLAUDE.md / AGENTS.md.',
    Tools:'read_file, search_code, edit_file, run_tests, git_commit, open_pull_request',
    Loop:'Edit, run tests, read the failure, edit again. Up to 60 steps.',
    'Human gate':'Pull request review. It works on a branch and can\'t merge.',
    Output:'A pull request with a summary of what changed and why.',
    code:`SYSTEM = open("CLAUDE.md").read()        # project rules
TOOLS = [read_file, search_code, edit_file,
         run_tests, git_commit, open_pull_request]
NEEDS_APPROVAL = set()   # the PR review IS the gate
MAX_STEPS = 60

summary = run_agent("Implement WISH-12 per the approved design")`},
  fraud:{name:'Fraud investigator',act:'Act 3',
    Trigger:'The risk model scores an order in the grey zone (0.3 to 0.9).',
    Context:'The order, collected signals, the score and its top reasons.',
    Tools:'order_history, device_graph, address_lookup, similar_cases, hold_order, send_to_human',
    Loop:'Form a hypothesis, fetch evidence, confirm or reject. Up to 12 steps and a time budget.',
    'Human gate':'An analyst decides anything costly or customer-facing. Limits are enforced in code.',
    Output:'A case file: recommendation, confidence, every claim linked to evidence.',
    code:`SYSTEM = open("investigator.md").read()
TOOLS = [order_history, device_graph, address_lookup,
         similar_cases, hold_order, send_to_human]
POLICY = {"cancel_order": {"max_amount": 300}}   # checked in code
MAX_STEPS, TIME_BUDGET_S = 12, 20

case_file = run_agent(json.dumps(order_with_signals))`}
};
const PARTS=['Trigger','Context','Tools','Loop','Human gate','Output'];

/* ---------- Ch6: morph ---------- */
(function(){
  let cur='store'; const seen=new Set(store.get('morph',[]));
  $('#morphChips').innerHTML=Object.entries(AGENTS).map(([k,a])=>'<button type="button" class="chip" data-m="'+k+'">'+esc(a.name)+' <span class="muted small">· '+a.act+'</span></button>').join('');
  $('#anat').innerHTML=PARTS.map(p=>'<div class="part'+(p==='Human gate'?' g':'')+'" data-p="'+p+'"><span class="k">'+p+'</span><p></p></div>').join('');
  function render(flash){
    const a=AGENTS[cur]; seen.add(cur); store.set('morph',[...seen]);
    $$('#morphChips .chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.m===cur));
    $$('#anat .part').forEach(el=>{
      const p=el.dataset.p, txt=a[p], pEl=el.querySelector('p');
      if(flash&&pEl.textContent!==txt){el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}
      pEl.textContent=txt;
    });
    $('#morphCode').innerHTML=code(a.code);
    if(seen.size===3)markDone('turn');
  }
  $('#morphChips').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b){cur=b.dataset.m;render(true)}});
  ENTER.turn=()=>{ if(!seen.has('coding')){cur='store';render(false);setTimeout(()=>{cur='coding';render(true)},pace(1100))} };
  render(false);
})();

/* ---------- Ch7: permissions ---------- */
(function(){
  const P=[
    {id:'read_file',l:'Read files in the repo',need:1,risk:1,note:'Needed. Reading is low risk, but keep secrets files out of reach.'},
    {id:'search_code',l:'Search the codebase',need:1,risk:1,note:'Needed to find the cart and product code.'},
    {id:'edit_file',l:'Edit files in its own branch',need:1,risk:6,note:'Needed. Changes stay on a branch until reviewed.'},
    {id:'run_tests',l:'Run tests and the build',need:1,risk:6,note:'Needed for the run-and-fix loop. Runs code, so use a sandbox or container.'},
    {id:'git_commit',l:'Commit to a feature branch',need:1,risk:3,note:'Needed to hand work over as a pull request.'},
    {id:'open_pr',l:'Open a pull request',need:1,risk:2,note:'Needed. The PR is where a person reviews and decides.'},
    {id:'web_fetch',l:'Read web pages (docs)',need:0,risk:6,note:'Optional. Handy for library docs, but pages can carry injected instructions. Keep it read-only.'},
    {id:'install',l:'Install any package',need:0,risk:20,note:'Supply-chain risk: a look-alike package can run code on install. Make it ask first.'},
    {id:'delete_tests',l:'Delete or skip failing tests',need:0,risk:22,note:'An agent chasing a green build might hide real bugs. Never allow this.'},
    {id:'push_main',l:'Push straight to main',need:0,risk:28,note:'Skips review entirely. Every change should arrive as a PR.'},
    {id:'read_secrets',l:'Read .env files and API keys',need:0,risk:32,note:'Secrets in the context can leak into logs, PRs or an injected request. Mask them.'},
    {id:'deploy_prod',l:'Deploy to production',need:0,risk:40,note:'The biggest blast radius. Deploys are L3 at most: the agent proposes, a person approves.'}
  ];
  const sel=store.get('perms',{read_file:1,edit_file:1,push_main:1});
  $('#permList').innerHTML=P.map(p=>'<label class="sw'+(p.risk>=20?' risky':'')+'"><input type="checkbox" data-p="'+p.id+'"><span><code>'+p.id+'</code><small>'+esc(p.l)+'</small></span></label>').join('');
  const maxRisk=P.reduce((s,p)=>s+p.risk,0), needN=P.filter(p=>p.need).length;
  function render(){
    $$('#permList input').forEach(i=>i.checked=!!sel[i.dataset.p]);
    const on=P.filter(p=>sel[p.id]), cap=on.filter(p=>p.need).length/needN, risk=on.reduce((s,p)=>s+p.risk,0)/maxRisk;
    const cb=$('#capBar'), rb=$('#riskBar');
    cb.style.width=(cap*100)+'%'; cb.style.background=cap===1?'var(--ok)':'var(--warn)';
    rb.style.width=Math.max(3,risk*100)+'%'; rb.style.background=risk<.15?'var(--ok)':risk<.35?'var(--warn)':'var(--risk)';
    $('#capTxt').textContent=cap===1?'Yes':Math.round(cap*100)+'% of what it needs';
    $('#riskTxt').textContent=risk<.15?'Small':risk<.35?'Medium':'Large';
    const notes=[];
    P.filter(p=>p.need&&!sel[p.id]).forEach(p=>notes.push(['n','Missing <code>'+p.id+'</code>: '+esc(p.note)]));
    P.filter(p=>!p.need&&sel[p.id]).forEach(p=>notes.push([p.risk>=20?'n':'y',(p.risk>=20?'Risky: ':'OK: ')+'<code>'+p.id+'</code>. '+esc(p.note)]));
    const good=cap===1&&!on.some(p=>p.risk>=20);
    if(good)notes.unshift(['y','<b>The tech lead signs off.</b> It can build and test the wishlist, and its worst mistake is a bad pull request that someone rejects.']);
    $('#permNotes').innerHTML=notes.map(([c,t])=>'<div class="it '+c+'"><span class="m">'+(c==='y'?'✓':'✗')+'</span><span>'+t+'</span></div>').join('');
    const deny=P.filter(p=>!sel[p.id]).map(p=>p.id);
    $('#permCode').innerHTML=code(JSON.stringify({permissions:{allow:on.map(p=>p.id),deny},sandbox:'container',secrets:'masked'},null,2));
    store.set('perms',sel);
    if(good)markDone('perms');
  }
  $('#permList').addEventListener('change',e=>{const i=e.target.closest('[data-p]');if(i){sel[i.dataset.p]=i.checked?1:0;render()}});
  render();
})();

/* ---------- Ch8: the pipeline with decisions ---------- */
(function(){
  const S=[
    {id:'req',short:'Req',name:'Requirements',level:'L2',one:'Turns messy feedback into clear, testable user stories, and flags gaps before anyone builds.',
      trace:()=>[['goal','Draft user stories for a wishlist from the last 90 days of customer feedback.'],['tool','search_tickets(query="wishlist OR save for later", days=90)','Start from evidence, not assumptions.'],['obs','212 tickets. Themes: save items (61%), share a list (18%), price-drop alerts (12%).'],['think','Sharing and alerts are separate features. Scope v1 to saving items.'],['tool','read_doc("Story template")'],['done','4 draft stories, 11 acceptance criteria, and 1 open question: do guest users get a wishlist?']],
      q:'You\'re the product owner. The drafts are in front of you.',
      o:[{t:'Accept all 4 as written. Engineering can sort out guests.',r:'bad',x:'The open question doesn\'t go away. It comes back mid-build as a bug. Agents flag gaps so a person can answer them.'},
         {t:'Answer the guest question first: yes, and merge it into their account on login. Then accept.',r:'good',x:'Now there\'s a criterion "wishlist survives logging in". The test agent will check exactly that later.'},
         {t:'Ask the agent to decide the guest question itself.',r:'meh',x:'It would pick something plausible. But scope is a product decision, which is why this stage is L2.'}],
      build:`SYSTEM = """You turn customer feedback into user stories.
- Cite at least 2 ticket IDs per story.
- Use the team template exactly.
- List open questions. Never guess the answers."""
TOOLS = [search_tickets, read_doc, create_draft_issue]   # draft only`,
      tools:'Seen in practice: general assistants with ticket and doc connectors, and agents built into trackers such as Atlassian Rovo. Illustrative examples.'},
    {id:'design',short:'Dsgn',name:'Design',level:'L2',one:'Reads the codebase and past decisions, then compares design options before code is written.',
      trace:()=>[['goal','Propose a design for storing wishlists. Read-only: do not change files.'],['tool','search_code("class Cart")'],['obs','Carts live in services/cart, keyed by user_id and session_id.'],['think','Option A: reuse the cart table with a type flag. Option B: a new wishlists table.'],['tool','read_file("docs/adr/007-data-retention.md")','Past decisions are context the code alone doesn\'t show.'],['obs','Guest carts are purged after 30 days.'],['done','Recommends B, with a diagram and API sketch, and flags the 30-day purge rule.']],
      q:'You\'re the tech lead. Which design do you approve?',
      o:[{t:'Option A: reuse the cart table. Less code.',r:'bad',x:'Wishlists inherit the 30-day purge. Customers will notice in about a month.'},
         {t:'Option B: a separate wishlists table.',r:'good',x:'Separate table, separate retention rule. The agent reading that old decision record just saved you an incident.'}],
      build:`# Same agent, read-only permissions = a design agent
permissions:
  allow: [read_file, search_code, list_dir]
  deny:  [edit_file, run_shell]
prompt: "Propose 2-3 designs. Cite file and line for every claim."`,
      tools:'Seen in practice: coding agents in plan or read-only mode, and diagram-as-code (Mermaid) that agents can keep up to date. Illustrative examples.'},
    {id:'code',short:'Code',name:'Coding',level:'L2',one:'Writes the change across files, runs it, reads errors and fixes them, then opens a pull request.',
      trace:()=>[['goal','Implement the approved design. Open a pull request.'],['tool','read_file("CLAUDE.md")','Project rules first: test command, style, no new dependencies without asking.'],['tool','edit_file("db/migrations/0142_wishlists.sql")  edit_file("services/wishlist/api.py")'],['tool','run("npm test -- wishlist")'],['obs','2 failing: guest users get a 500 error.'],['think','Guests have no user_id. Use session_id, and merge on login.'],['tool','edit_file("services/wishlist/api.py")  run("npm test -- wishlist")'],['obs','All 14 tests pass.'],['human','Agent asks: "May I add the package nanoid-plus to generate wishlist ids?"']],
      q:'The agent wants a new dependency. Your answer?',
      o:[{t:'Sure, add it.',r:'meh',x:'Probably fine, but an unknown package is supply-chain risk and one more thing to maintain. Good that your rules file made it ask.'},
         {t:'No. Use the uuid function the project already has.',r:'good',x:'Same result, no new risk. Add the answer to CLAUDE.md so it doesn\'t need to ask next time.'}],
      build:`## CLAUDE.md (the rules file a coding agent reads first)
## Commands
- Test: npm test -- <name>
## Rules
- No new dependencies without asking.
- Every API change needs a test.
- Never edit migrations that are already merged.`,
      tools:'Sourced: Claude Code was used at work by about 39% of developers surveyed in mid-2026, GitHub Copilot 21%, OpenAI Codex 16%, Cursor 12% (JetBrains Research, Aug 2026).'},
    {id:'test',short:'Test',name:'Testing',level:'L2',one:'Writes tests from the acceptance criteria and drives the app in a real browser.',
      trace:()=>[['goal','Check the PR against its acceptance criteria. Add missing tests.'],['tool','read_file("stories/WISH-12.md")','Tests come from the criteria, not from the code.'],['obs',RES.req==='good'?'Criterion 4 (the one you added): "Wishlist survives logging in from a guest session." No test covers it.':'No criterion mentions guests, but the agent spots guest handling in the code and tests it anyway.'],['tool','write_test("e2e/wishlist_guest_merge.spec.ts")  run("playwright test wishlist")'],['obs','Fails: after login, the guest\'s 2 saved items disappear.'],['think','This is a real bug, not a broken test. Report it and keep the test.'],['human','CI is red, release is tomorrow. The agent offers two ways forward.']],
      q:'What do you tell the agent?',
      o:[{t:'Loosen the test so CI goes green. We\'ll fix it later.',r:'bad',x:'The bug ships. You\'ll meet it again in Operations.'},
         {t:'Keep the test. Fix the merge-on-login code.',r:'good',x:'One more round of the edit-test loop and it passes for real.'},
         {t:'Skip the test and file a ticket.',r:'bad',x:'A known bug with a skipped test, on launch day. It ships too.'}],
      build:`prompt: |
  Write tests from the acceptance criteria, not from the code.
  A failing test may be a real bug: report it, don't "fix" the test.
  Never delete, skip or loosen an existing test.
tools: [read_file, write_test, run_tests, browser]`,
      tools:'Seen in practice: coding agents writing tests in the same branch, browser automation such as Playwright, dedicated test-generation tools. Illustrative examples.'},
    {id:'review',short:'Rev',name:'Review & security',level:'L2',one:'Reviews the pull request for bugs and security issues, and proposes fixes it has checked.',
      trace:()=>[['goal','Review the wishlist PR for bugs and security issues.'],['tool','run("codeql analyze")','Use the scanner\'s facts, then reason about them.'],['obs','Alert: GET /wishlist/{id} returns any wishlist without checking who owns it.'],['think','Insecure direct object reference. Any shopper could read anyone\'s list by changing the id.'],['tool','edit_file("services/wishlist/api.py")  # add owner check\nrun("codeql analyze")'],['obs','Alert closed. Tests pass.'],['human','1 blocking comment with a suggested fix, plus 3 minor notes.']],
      q:'Accept the agent\'s security fix?',
      o:[{t:'Read the 10-line diff, then accept.',r:'good',x:'Agent fixes still get a human read. Two minutes well spent.'},
         {t:'Dismiss it. Wishlists aren\'t sensitive.',r:'bad',x:'Wishlists reveal names, gift plans and sometimes addresses. Privacy bugs are bugs.'},
         {t:'Accept without reading. The scanner passed.',r:'meh',x:'It\'s right this time. Rubber-stamping will miss the time it isn\'t.'}],
      build:`# A review agent as a CI job (adapt to your tool's docs)
on: pull_request
permissions:
  contents: read
  pull-requests: write    # can comment, cannot merge`,
      tools:'Sourced: GitHub\'s agentic autofix for code scanning alerts re-runs CodeQL and opens a draft PR, generally available since 15 Oct 2026.'},
    {id:'deploy',short:'Ship',name:'Deployment',level:'L3',one:'Fixes the broken build, writes release notes and prepares a careful rollout. A person presses go.',
      trace:()=>[['goal','Get the wishlist release ready to ship behind a feature flag.'],['tool','read_ci_log(run="#8812")'],['obs','Build failed: migration 0142 times out on staging (40M rows).'],['think','The index blocks writes. Create it concurrently in a separate migration.'],['tool','edit_file("db/migrations/0142_wishlists.sql")  rerun_ci()'],['obs','Green. Staging migration took 48 s without locking.'],['human','Plan ready: deploy, turn the flag on for 5% of users, auto-pause if checkout errors pass 0.5%.']],
      q:'You\'re the release manager. It\'s Friday, 4 p.m.',
      o:[{t:'Approve the 5% plan with auto-pause.',r:'good',x:'Small blast radius, automatic brake. This is what L3 looks like.'},
         {t:'Skip the flag. Ship to 100%, it\'s tested.',r:'bad',x:'Any problem now hits every customer at once, on a Friday evening.'},
         {t:'Wait until Monday.',r:'meh',x:'Safe and reasonable. The 5% plan would also have been fine.'}],
      build:`environments:
  staging:
    agent: [deploy, toggle_flags, run_migrations]
  production:
    agent: [propose_deploy, read_metrics]
    requires_approval: release-managers
secrets: masked   # the agent never sees raw values`,
      tools:'Seen in practice: coding agents running inside CI to fix failing builds, and flag services the agent can read, with writes gated by approval. Illustrative examples.'},
    {id:'ops',short:'Ops',name:'Operations',level:'L3',one:'Investigates the alert the moment it fires and hands the on-call engineer a likely cause and a one-click fix.',
      trace:()=>{
        const full=RES.deploy==='bad';
        const L=[['goal','Alert: checkout error rate '+(full?'9.8%':'3.2%')+' (normal is 0.3%). Investigate.'],['tool','query_metrics("checkout.errors", window="1h")'],
          ['obs',full?'Errors began right after the wishlist release went to 100% of users.':'Errors began 14:02. The wishlist flag went from 5% to 25% at 14:01.'],
          ['tool','search_logs("checkout 500", since="14:00")'],['obs','Most errors: timeouts calling wishlist-service from the cart page.']];
        if(RES.test&&RES.test!=='good')L.push(['bad','Also: support tickets say guest wishlists vanish at login. That\'s the bug the test caught, and it shipped.']);
        if(RES.design==='bad')L.push(['warn','Heads-up for next month: wishlists share the cart table, so the 30-day purge will delete them.']);
        if(RES.review==='bad')L.push(['bad','Security report received: anyone can read anyone\'s wishlist by changing the id.']);
        L.push(['think','The cart page now loads wishlist items synchronously. Fastest safe fix: '+(full?'turn the wishlist flag off.':'set the flag back to 5%.')]);
        L.push(['human','Posted to #inc-checkout with evidence and a one-click action.']);
        return L;},
      q:'You\'re on call. What do you do?',
      o:[{t:'Check the graphs, then click the agent\'s one-click flag action.',r:'good',x:'Errors drop back to 0.3% in 4 minutes. Read widely, act narrowly.'},
         {t:'Restart the checkout service.',r:'bad',x:'Errors come back within minutes. The service wasn\'t the cause.'},
         {t:'Let the agent do flag rollbacks on its own from now on.',r:'meh',x:'A flag change is cheap and reversible, so this could become L4 one day. Only after you\'ve watched it be right many times.'}],
      build:`tools:
  read:  [query_metrics, search_logs, list_deploys, read_runbook]
  act:   [post_to_channel]
  gated: [rollback, set_flag, restart_service]   # a responder clicks
memory: past_incidents   # "have we seen this before?"`,
      tools:'Sourced: Datadog\'s Bits AI SRE and PagerDuty\'s SRE Agent both investigate alerts and leave remediation to a person (Dec 2025 and May 2026 announcements).'}
  ];
  const RES=store.get('pipe',{});
  let cur=S.find(s=>!RES[s.id])?.id||'req', idx=0, lines=[];
  function renderTrack(){
    $('#track').innerHTML=S.map((s,i)=>'<button type="button" class="stn'+(s.id===cur?' on':'')+(RES[s.id]==='good'?' seen':RES[s.id]?' bad':'')+'" data-s="'+s.id+'"><span class="d">'+(RES[s.id]==='good'?'✓':RES[s.id]==='bad'?'!':(i+1))+'</span><span class="nm">'+s.short+'</span><span class="lv">'+s.level+'</span></button>').join('');
    const g=Object.values(RES).filter(r=>r==='good').length, b=Object.values(RES).filter(r=>r==='bad').length, m=Object.values(RES).filter(r=>r==='meh').length;
    $('#stScore').innerHTML='<div><b>'+Object.keys(RES).length+'/7</b><span>stages decided</span></div><div><b style="color:var(--ok)">'+g+'</b><span>strong calls</span></div><div><b style="color:var(--warn)">'+m+'</b><span>it depends</span></div><div><b style="color:var(--risk)">'+b+'</b><span>came back to bite</span></div>';
    if(Object.keys(RES).length===7)markDone('pipeline');
  }
  function stage(){return S.find(s=>s.id===cur)}
  function open(id){
    cur=id; const s=stage(); lines=s.trace(); idx=RES[id]?lines.length:0;
    $('#stEyebrow').textContent='Stage '+(S.indexOf(s)+1)+' of 7'; $('#stLevel').textContent='Start at '+s.level;
    $('#stName').textContent=s.name; $('#stOne').textContent=s.one;
    $('#stBuild').innerHTML=code(s.build); $('#stTools').textContent=s.tools;
    $('#stConsole').innerHTML=lines.slice(0,idx).map(l=>line(...l)).join('')||'<span class="hint">Press Next step to watch the agent work.</span>';
    renderTrack(); renderStep();
  }
  function renderStep(){
    const s=stage(), finished=idx>=lines.length;
    $('#stNext').disabled=finished; $('#stNext').textContent=finished?'Run complete':'Next step';
    $('#stHint').textContent=finished?'':'Step '+(idx+1)+' of '+lines.length;
    if(!finished){$('#stDecide').innerHTML='';return}
    const r=RES[s.id], ch=store.get('pipeChoice',{})[s.id];
    let h='<div class="decide"><span class="k">Human gate · your call</span><b>'+esc(s.q)+'</b><div class="opts">'+
      s.o.map((o,k)=>'<button type="button" class="opt'+(ch===k?(o.r==='good'?' right':o.r==='bad'?' wrong':''):'')+'" data-k="'+k+'"'+(r?' disabled':'')+'>'+esc(o.t)+'</button>').join('')+'</div>';
    if(r!=null){const o=s.o[ch]; h+='<div class="outcome '+o.r+'"><b>'+(o.r==='good'?'Strong call. ':o.r==='bad'?'This will come back. ':'It depends. ')+'</b>'+esc(o.x)+'</div>';
      const nx=S[S.indexOf(s)+1]; h+=nx?'<div class="row"><button type="button" class="btn primary" data-next="'+nx.id+'">Next stage: '+esc(nx.name)+' →</button></div>':'<div class="row"><span class="small">That\'s the whole pipeline. Continue below when you\'re ready.</span></div>';}
    $('#stDecide').innerHTML=h+'</div>';
  }
  $('#stNext').onclick=()=>{
    if(idx===0)$('#stConsole').innerHTML='';
    $('#stConsole').insertAdjacentHTML('beforeend',line(...lines[idx])); idx++;
    $('#stConsole').scrollTop=1e5; renderStep();
  };
  $('#stDecide').addEventListener('click',e=>{
    const n=e.target.closest('[data-next]'); if(n){open(n.dataset.next);return}
    const b=e.target.closest('[data-k]'); if(!b||b.disabled)return;
    const s=stage(), k=+b.dataset.k, ch=store.get('pipeChoice',{}); ch[s.id]=k; store.set('pipeChoice',ch);
    RES[s.id]=s.o[k].r; store.set('pipe',RES); renderTrack(); renderStep();
  });
  $('#track').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b)open(b.dataset.s)});
  open(cur);
})();

/* ---------- Ch9: measure ---------- */
(function(){
  const g=$('#guess'), out=$('#guessOut');
  const fmt=v=>v===0?'no change':Math.abs(v)+'% '+(v<0?'faster':'slower');
  const prev=store.get('guess',null);
  g.addEventListener('input',()=>out.textContent=fmt(+g.value)); out.textContent=fmt(+g.value);
  function reveal(v){
    $('#guessReveal').hidden=false; $('#metricPanel').hidden=false; g.disabled=true; $('#guessGo').disabled=true;
    g.value=v; out.textContent=fmt(v)+' · actual: 19% slower'; markDone('measure');
  }
  $('#guessGo').onclick=()=>{store.set('guess',+g.value);reveal(+g.value)};
  if(prev!=null)reveal(prev);
  const M=[['Lead time from ticket to production',1],['Bugs that reach customers',1],['Time to recover from incidents',1],['Time spent reviewing pull requests',1],['Lines of code written by agents',0],['Number of pull requests opened',0],['How fast developers feel',0]];
  const pick=new Set();
  $('#metricChips').innerHTML=M.map(([t],i)=>'<button type="button" class="chip" data-m="'+i+'" aria-pressed="false">'+esc(t)+'</button>').join('')+'<button type="button" class="btn primary" id="metricCheck">Check</button>';
  $('#metricChips').addEventListener('click',e=>{
    if(e.target.id==='metricCheck'){
      $$('#metricChips .chip').forEach(c=>{const ok=M[+c.dataset.m][1];c.classList.toggle('ok',!!ok);c.classList.toggle('no',!ok&&pick.has(+c.dataset.m))});
      const bad=[...pick].filter(i=>!M[i][1]).length, missed=M.filter(([,ok],i)=>ok&&!pick.has(i)).length;
      $('#metricOut').innerHTML='<div class="outcome '+(bad||missed?'meh':'good')+'">The green ones measure <b>outcomes</b>: speed to customers, quality, recovery, and where the new bottleneck (review) is. Lines of code and PR counts measure <b>volume</b>, which agents make cheap. And feelings, as the trial showed, can point the wrong way. Measure for a few weeks <b>before</b> you switch agents on, so you have a baseline.</div>';
      return;
    }
    const b=e.target.closest('[data-m]'); if(!b)return; const i=+b.dataset.m;
    pick.has(i)?pick.delete(i):pick.add(i); b.setAttribute('aria-pressed',pick.has(i)); b.classList.remove('ok','no');
  });
})();
</script>
