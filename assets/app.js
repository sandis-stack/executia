(function(){
  // Live execution status — rotating
  const statusEl = document.getElementById('live-status');
  if (statusEl) {
    const statuses = [
      'VALIDATION LAYER ACTIVE',
      'RULE ENGINE SYNCHRONIZED',
      'LEDGER CONNECTED',
      'EXECUTION READY',
      'AUDIT RECORDING',
      'REGISTRY LIVE'
    ];
    let si = 0;
    function updateStatus() {
      si = (si + 1) % statuses.length;
      statusEl.textContent = statuses[si];
    }
    setInterval(updateStatus, 4000);
  }

  // Live timestamp — UTC
  const ts = document.getElementById('live-ts');
  if (ts) {
    function updateTs() {
      const now  = new Date();
      const time = now.toLocaleTimeString('en-GB', {
        hour:     '2-digit',
        minute:   '2-digit',
        second:   '2-digit',
        timeZone: 'UTC'
      });
      ts.textContent = time + ' UTC';
    }
    updateTs();
    setInterval(updateTs, 1000);
  }

  function initShellNavigation() {
    const page = document.body.getAttribute('data-page');
    const pageActive = {
      entry: 'entry',
      engine: 'engine',
      pilot: 'pilot',
      one: 'one',
      docs: 'docs',
    };
    const activeNav = page ? pageActive[page] : null;
    if (activeNav) {
      document.querySelectorAll('[data-nav]').forEach(function (a) {
        if (a.getAttribute('data-nav') === activeNav) a.classList.add('active');
      });
    } else if (!page) {
      const path = window.location.pathname.replace(/\.html$/, '') || '/';
      document.querySelectorAll('[data-nav]').forEach(function (a) {
        const key = a.getAttribute('data-nav');
        const isActive =
          (key === 'entry' && (path === '/' || path === '/index' || path === '/entry')) ||
          (key === 'engine' && path === '/engine') ||
          (key === 'pilot' && (path === '/pilot' || path === '/pilot-mode' || path === '/request')) ||
          (key === 'one' && path === '/one') ||
          (key === 'docs' && (path === '/docs' || path === '/standard' || path === '/definition' || path === '/global'));
        if (isActive) a.classList.add('active');
      });
    }

    const menuToggle = document.querySelector('.menu-toggle');
    const nav = document.querySelector('.nav');
    if (menuToggle && nav && !menuToggle.dataset.shellBound) {
      menuToggle.dataset.shellBound = '1';
      menuToggle.addEventListener('click', function () {
        const open = nav.classList.toggle('open');
        menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      nav.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () {
          nav.classList.remove('open');
          menuToggle.setAttribute('aria-expanded', 'false');
        });
      });
    }
  }

  // Initialize shell navigation on every page. Some pages (including ENTRY)
  // render the header statically and therefore do not have [data-platform-header].
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShellNavigation);
  } else {
    initShellNavigation();
  }

  const demo = document.getElementById('execution-demo-form');
  if(demo && !document.getElementById('living-engine-form')){
    const set=(id,v,c)=>{const el=document.getElementById(id); if(!el)return; el.textContent=v; el.className=c||'';};
    demo.addEventListener('submit', async e=>{
      e.preventDefault();
      const text=(document.getElementById('demo-input')?.value||'').trim();
      set('s-request','RUNNING'); set('s-validation','CHECKING'); set('s-decision','—'); set('s-registry','—'); set('s-ledger','—'); set('s-audit','—');
      const msg=document.getElementById('demo-message'); if(msg) msg.textContent='Execution engine is validating the request.';
      try{
        const res={ok:false}; // BACKLOG-658/665: dead demo host removed — no network call
        const json=await res.json().catch(()=>({}));
        if(!res.ok||json.ok===false) throw new Error(json.error||'ENGINE_UNAVAILABLE');
        set('s-request','ACCEPTED'); set('s-validation',json.validation||'PASSED'); set('s-decision',json.decision||'APPROVED'); set('s-registry',json.registry_status||'COMMITTED'); set('s-ledger',json.ledger_status||'RECORDED'); set('s-audit',json.audit_status||'TRACEABLE');
        if(msg) msg.textContent='Live execution completed. Open the engine registry for full proof.';
        try{
          sessionStorage.setItem(window.EXECUTIA_PUBLIC_FUNNEL?.ENGINE_RUN_KEY||'executia.publicFunnel.engine.v1',JSON.stringify({
            missionText:text,
            completed:true,
            decision:json.decision||'APPROVED',
            validation:json.validation||'PASSED',
            recordedAt:new Date().toISOString()
          }));
          window.EXECUTIA_PUBLIC_FUNNEL?.wirePilotLinks?.();
          window.EXECUTIA_PUBLIC_FUNNEL?.wirePilotBanner?.();
          window.EXECUTIA_PUBLIC_FUNNEL?.refreshEngineHandoff?.();
        }catch(_e){}
      }catch(err){
        set('s-request','ENGINE CONNECTION REQUIRED'); set('s-validation','—'); set('s-decision','—'); set('s-registry','—'); set('s-ledger','—'); set('s-audit','—');
        if(msg) msg.textContent='Open the live engine for validated proof. No approval is shown without engine confirmation.';
      }
    });
  }

  const req=document.getElementById('request-form');
  if(req){
    if(window.EXECUTIA_PUBLIC_FUNNEL) window.EXECUTIA_PUBLIC_FUNNEL.prefillRequest(req);
    req.addEventListener('submit',async e=>{
      e.preventDefault();
      const msg=document.getElementById('form-message');
      msg.textContent='Sending…'; msg.className='form-msg';
      const payload=Object.fromEntries(new FormData(req));
      try{
        // BACKLOG-724 W5 — UTF-8 byte length of JSON; >16384 → 413 copy without a request.
        // maxlength=14000 is a character cap (stops most oversize); byte check catches multi-byte (e.g. ø).
        const body=JSON.stringify(payload);
        if(new TextEncoder().encode(body).length>16384){
          msg.textContent='Your message is too long. Please shorten it and send again.'; msg.className='form-msg error';
          return;
        }
        const res=await fetch('/api/request',{method:'POST',headers:{'Content-Type':'application/json'},body});
        const json=await res.json().catch(()=>({}));
        // BACKLOG-714 H4 — distinct 413 copy; keep typed text (no reset).
        if(res.status===413||json.error==='PAYLOAD_TOO_LARGE'){
          msg.textContent='Your message is too long. Please shorten it and send again.'; msg.className='form-msg error';
          return;
        }
        if(!res.ok||json.ok===false) throw new Error(json.error||'REQUEST_FAILED');
        // BACKLOG-570 — success only when API ok (email sent).
        msg.textContent='Request received. We will reply in writing within 48 hours.'; msg.className='form-msg success'; req.reset();
        // BACKLOG-1222 B3 — hide calculator box after successful reset (empty box otherwise).
        const calcWrap=document.getElementById('calculator-summary-wrap');
        if(calcWrap) calcWrap.hidden=true;
      }catch(err){
        msg.textContent='Could not send the request. Email contact@executia.io and we will help.'; msg.className='form-msg error';
      }
    });
  }
})();
