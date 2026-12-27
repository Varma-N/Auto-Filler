// page-bridge.js (MAIN world) - v11 Fast
(function () {
  if (window.__TTD_PAGE_BRIDGE_V11__) return;
  window.__TTD_PAGE_BRIDGE_V11__ = true;

  const FIELD_RULES = [
    { key: 'email', regex: /(e-?mail|mail)/i },
    { key: 'pincode', regex: /(pin\s*code|pincode|postal|zip)/i },
    { key: 'city', regex: /(city|town|district)/i },
    { key: 'state', regex: /(state|province)/i },
    { key: 'country', regex: /(country|nation)/i },
    { key: 'age', regex: /(^|\b)(age|dob|birth)/i },
    {
      key: 'fullName',
      regex: /(pilgrim.*name|full.*name|devotee.*name|member.*name|person.*name|\bname\b)/i,
      exclude: /(father|mother|spouse|husband|wife|gotram|gothram|id|proof|city|state|country|email|mail|user\s*name|mobile|phone)/i
    }
  ];

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const normalize = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  function isVisible(el) {
    if (!el || el.type === 'hidden') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0 || el.offsetParent !== null;
  }

  function ensureInView(el) {
    if (!el) return;
    try {
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        el.scrollIntoView({ block: 'center', inline: 'center' });
      }
    } catch (e) {}
  }

  function getDescriptor(el) {
    const parts = [
      el.getAttribute('name') || '',
      el.id || '',
      el.getAttribute('label') || '',
      el.getAttribute('placeholder') || '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('autocomplete') || ''
    ];
    if (el.id) {
      try {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl) parts.push(lbl.textContent || '');
      } catch (e) {}
    }
    const parentLabel = el.closest('label');
    if (parentLabel) parts.push(parentLabel.textContent || '');
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  function matchFieldKey(descriptor, el) {
    const name = normalize(el.getAttribute('name') || '');
    if (name === 'idtype' || name === 'photoidtype') return 'idType';
    if (name === 'idnumber' || name === 'idproofnumber') return 'idNumber';
    if (name === 'gender') return 'gender';
    if (name === 'pilgrimemail' || name === 'email') return 'email';
    if (name === 'city') return 'city';
    if (name === 'state') return 'state';
    if (name === 'country') return 'country';
    if (name === 'pincode' || name === 'zipcode') return 'pincode';
    if (name === 'age') return 'age';
    if (name === 'name' || name === 'fullname' || name === 'pilgrimname') return 'fullName';

    for (const rule of FIELD_RULES) {
      if (rule.exclude && rule.exclude.test(descriptor)) continue;
      if (rule.regex.test(descriptor)) return rule.key;
    }
    return null;
  }

  function getLiveElementsByKey(key) {
    const nameMap = {
      gender: ["gender"],
      idType: ["idType", "photoIdType"],
      idNumber: ["idNumber", "idProofNumber"],
      email: ["pilgrimEmail", "email"],
      city: ["city"],
      state: ["state"],
      country: ["country"],
      pincode: ["pincode", "zipcode"],
      age: ["age"],
      fullName: ["name", "fullName", "pilgrimName"],
    };
    const names = nameMap[key] || [];
    if (!names.length) return [];
    const selector = names
      .map(n => `input[name="${n}"], select[name="${n}"]`)
      .join(", ");
    return Array.from(document.querySelectorAll(selector)).filter(isVisible);
  }

  function getReactProps(node) {
    if (!node) return null;
    try {
      const key = Object.keys(node).find(
        k => k.startsWith('__reactProps$') || k.startsWith('__reactEventHandlers$')
      );
      return key ? node[key] : null;
    } catch (e) {
      return null;
    }
  }

  function makeFakeEvent(el, type, valueStr) {
    return {
      target: el,
      currentTarget: el,
      srcElement: el,
      type,
      bubbles: true,
      cancelable: true,
      defaultPrevented: false,
      isTrusted: true,
      nativeEvent: { target: el, type, isTrusted: true, value: valueStr },
      preventDefault() {},
      stopPropagation() {},
      persist() {},
      isDefaultPrevented() { return false; },
      isPropagationStopped() { return false; }
    };
  }

  function triggerReactHandler(el, valueStr) {
    try {
      const props = getReactProps(el);
      if (!props) return false;
      const fakeEvent = makeFakeEvent(el, 'change', valueStr);
      let called = false;
      if (typeof props.onChange === 'function') { props.onChange(fakeEvent); called = true; }
      if (typeof props.onInput === 'function') { props.onInput(fakeEvent); called = true; }
      return called;
    } catch (e) {
      return false;
    }
  }

  function setNativeValue(el, valueStr) {
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    const oldValue = el.value;
    if (el._valueTracker) {
      try { el._valueTracker.setValue(oldValue); } catch (e) {}
    }
    if (nativeSetter) nativeSetter.call(el, valueStr);
    else el.value = valueStr;
  }

  function dispatchStandardEvents(el, valueStr) {
    try {
      el.dispatchEvent(new InputEvent('beforeinput', {
        bubbles: true, cancelable: true, composed: true, inputType: 'insertText', data: valueStr
      }));
    } catch (e) {}
    try {
      el.dispatchEvent(new InputEvent('input', {
        bubbles: true, cancelable: true, composed: true, inputType: 'insertText', data: valueStr
      }));
    } catch (e) {
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  function fillTextInput(el, valueStr) {
    try { el.focus(); } catch (e) {}
    try {
      if (el.value) {
        el.select();
        document.execCommand('delete', false, null);
      }
      document.execCommand('insertText', false, valueStr);
    } catch (e) {}
    if (el.value !== valueStr) {
      setNativeValue(el, valueStr);
      dispatchStandardEvents(el, valueStr);
    }
    triggerReactHandler(el, valueStr);
    return el.value === valueStr;
  }

  function setSelectValue(el, value) {
    const target = normalize(value);
    if (!target) return false;
    let matched = null;
    for (const opt of Array.from(el.options)) {
      const val = normalize(opt.value);
      const txt = normalize(opt.textContent);
      if (val === target || txt === target || txt.includes(target) || (val && val.length > 1 && target.includes(val))) {
        matched = opt;
        break;
      }
    }
    if (!matched) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
    if (setter) setter.call(el, matched.value);
    else el.value = matched.value;
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    triggerReactHandler(el, matched.value);
    return el.value === matched.value;
  }

  function matchesDropdownOption(optionText, targetValue, key) {
    const opt = normalize(optionText);
    const tgt = normalize(targetValue);
    if (!opt || !tgt || opt.length > 55) return false;

    if (key === 'gender') {
      const hasMale = /\bmale\b/i.test(opt);
      const hasFemale = /\bfemale\b/i.test(opt);
      const hasOther = /\bother\b|\btransgender\b/i.test(opt);
      
      // Reject containers that hold multiple options
      if ((hasMale && hasFemale) || (hasMale && hasOther) || (hasFemale && hasOther)) {
        return false;
      }  

      if (tgt === 'male') return opt === 'male';
      if (tgt === 'female') return opt === 'female';
      if (tgt === 'other') return hasOther;
      return opt === tgt;
    }

    if (key === 'idType') {
      if (opt.includes('aadhaar') && opt.includes('passport')) return false;
      if (opt.includes('passport') && opt.includes('voter')) return false;
      if (opt.includes('aadhaar') && opt.includes('pan')) return false;

      const isAadhaar = tgt.includes('aadhaar') || tgt.includes('aadhar');
      const isPassport = tgt.includes('passport');
      const isVoter = tgt.includes('voter');
      const isPan = tgt.includes('pan');
      const isDriving = tgt.includes('driving') || tgt === 'dl';

      if (isAadhaar) return opt.includes('aadhaar') || opt.includes('aadhar');
      if (isPassport) return opt.includes('passport');
      if (isVoter) return opt.includes('voter');
      if (isPan) return opt.includes('pan');
      if (isDriving) return opt.includes('driving') || opt === 'dl';
      return opt === tgt || opt.includes(tgt);
    }

    return opt === tgt;
  }

  function hasReactClick(node) {
    const p = getReactProps(node);
    if (!p) return false;
    return (
      typeof p.onClick === 'function' ||
      typeof p.onMouseDown === 'function' ||
      typeof p.onPointerDown === 'function'
    );
  }

  function findVisibleOption(targetValue, key, inputEl) {
    const nodes = Array.from(document.querySelectorAll(
      'li, [role="option"], [role="menuitem"], [role="listbox"] *, div, span, button, p'
    ));
    const candidates = [];
    const tgtNorm = normalize(targetValue);

    for (const node of nodes) {
      if (node === inputEl || node.contains(inputEl)) continue;
      if (inputEl && inputEl.parentElement && node === inputEl.parentElement) continue;
      if (node.closest('#ttd-autofill-fab-host')) continue;

      const tag = node.tagName.toLowerCase();
      if (tag === 'input' || tag === 'label' || tag === 'select' || tag === 'textarea') continue;
      if (node.querySelector('input, select, textarea')) continue;
      if (!isVisible(node)) continue;

      const rawText = (node.innerText || node.textContent || '').trim();
      if (rawText.includes('\n') && rawText.split('\n').filter(Boolean).length > 1) continue;
      if (!matchesDropdownOption(rawText, targetValue, key)) continue;

      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      const hasClick = hasReactClick(node);
      const isOptionRole =
        node.getAttribute('role') === 'option' ||
        node.getAttribute('role') === 'menuitem' ||
        tag === 'li' ||
        tag === 'button';
      const isPointer = style.cursor === 'pointer';
      const isLeaf = node.children.length === 0;
      const exactMatch = normalize(rawText) === tgtNorm;

      candidates.push({
        node,
        score:
          (hasClick ? 150 : 0) +
          (isOptionRole ? 120 : 0) +
          (isPointer ? 60 : 0) +
          (exactMatch ? 100 : 0) +
          (isLeaf ? 40 : 0) -
          Math.floor((rect.width * rect.height) / 1000)
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.length ? candidates[0].node : null;
  }

  function dispatchSingleMouse(el, type) {
    if (!el) return;
    ensureInView(el);
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const base = {
      bubbles: true, cancelable: true, composed: true,
      view: window, clientX: x, clientY: y, button: 0
    };
    if (type === 'mousedown') el.dispatchEvent(new MouseEvent('mousedown', base));
    else if (type === 'mouseup') el.dispatchEvent(new MouseEvent('mouseup', base));
    else if (type === 'click') el.dispatchEvent(new MouseEvent('click', base));
  }

  function callReactOpenHandler(node, type) {
    const props = getReactProps(node);
    if (!props) return false;
    const fake = makeFakeEvent(node, type, '');
    let called = false;
    if (type === 'mousedown' && typeof props.onMouseDown === 'function') {
      props.onMouseDown(fake); called = true;
    }
    if (type === 'click' && typeof props.onClick === 'function') {
      props.onClick(fake); called = true;
    }
    if (type === 'focus' && typeof props.onFocus === 'function') {
      props.onFocus(fake); called = true;
    }
    return called;
  }

  // Fast polling for option after opening dropdown (up to maxMs)
    function waitForOptionWithObserver(el, targetValue, key, maxMs) {
    return new Promise(resolve => {
      // 1. Immediate check (already open or rendered synchronously)
      let immediate = findVisibleOption(targetValue, key, el);
      if (immediate) {
        resolve(immediate);
        return;
      }

      let done = false;
      let scheduled = false;
      let timeoutId = null;

      const cleanup = result => {
        if (done) return;
        done = true;
        observer.disconnect();
        if (timeoutId) clearTimeout(timeoutId);
        resolve(result || null);
      };

      const runCheck = () => {
        scheduled = false;
        if (done) return;
        const found = findVisibleOption(targetValue, key, el);
        if (found) cleanup(found);
      };

      const observer = new MutationObserver(() => {
        if (done || scheduled) return;
        scheduled = true;
        // queueMicrotask runs immediately after React commits DOM nodes (~0ms)
        if (typeof queueMicrotask === 'function') {
          queueMicrotask(runCheck);
        } else {
          setTimeout(runCheck, 0);
        }
      });

      observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden']
      });

      // Fallback timeout if this click attempt didn't open the dropdown
      timeoutId = setTimeout(() => cleanup(null), maxMs);
    });
  }

    async function tryTriggerAndWait(triggerFn, el, targetValue, key, maxMs) {
    // Start observer BEFORE triggering click so we never miss synchronous/microtask renders
    const waitPromise = waitForOptionWithObserver(el, targetValue, key, maxMs);
    try {
      triggerFn();
    } catch (e) {}
    return await waitPromise;
  }

  async function openAndFindOption(el, targetValue, key) {
    // Already open?
    let option = findVisibleOption(targetValue, key, el);
    if (option) return option;

    ensureInView(el);

    // Attempt 1: single native click
    option = await tryTriggerAndWait(
      () => {
        try { el.focus(); } catch (e) {}
        el.click();
      },
      el, targetValue, key, 80
    );
    if (option) return option;

    // Attempt 2: direct React onClick
    option = await tryTriggerAndWait(
      () => {
        const called =
          callReactOpenHandler(el, 'click') ||
          (el.parentElement && callReactOpenHandler(el.parentElement, 'click'));
        if (!called) el.click();
      },
      el, targetValue, key, 80
    );
    if (option) return option;

    // Attempt 3: single mousedown + mouseup
    option = await tryTriggerAndWait(
      () => {
        dispatchSingleMouse(el, 'mousedown');
        dispatchSingleMouse(el, 'mouseup');
      },
      el, targetValue, key, 100
    );
    if (option) return option;

    // Attempt 4: direct React onMouseDown
    option = await tryTriggerAndWait(
      () => {
        callReactOpenHandler(el, 'mousedown') ||
          (el.parentElement && callReactOpenHandler(el.parentElement, 'mousedown'));
      },
      el, targetValue, key, 100
    );
    if (option) return option;

    // Attempt 5: parent wrapper click
    if (el.parentElement) {
      option = await tryTriggerAndWait(
        () => el.parentElement.click(),
        el, targetValue, key, 150
      );
      if (option) return option;
    }

    return null;
  }

  function selectOptionElement(optionNode) {
    const chain = [optionNode];
    if (optionNode.parentElement) chain.push(optionNode.parentElement);
    if (optionNode.parentElement && optionNode.parentElement.parentElement) {
      chain.push(optionNode.parentElement.parentElement);
    }

    for (const node of chain) {
      const props = getReactProps(node);
      if (!props) continue;
      const fake = makeFakeEvent(node, 'mousedown', '');
      if (typeof props.onMouseDown === 'function') {
        props.onMouseDown(fake);
      }
      const fakeClick = makeFakeEvent(node, 'click', '');
      if (typeof props.onClick === 'function') {
        props.onClick(fakeClick);
        return true;
      }
    }

    try { optionNode.click(); } catch (e) {}
    dispatchSingleMouse(optionNode, 'click');
    return true;
  }

  async function selectCustomDropdown(el, targetValue, key) {
    if (el.tagName === 'SELECT') return setSelectValue(el, targetValue);

    if (normalize(el.value) && matchesDropdownOption(el.value, targetValue, key)) {
      return true;
    }

    const optionNode = await openAndFindOption(el, targetValue, key);

    if (optionNode) {
      selectOptionElement(optionNode);

      // Fast check: wait up to 60ms in 15ms steps for React to update el.value
      for (let i = 0; i < 4; i++) {
        if (normalize(el.value)) break;
        await sleep(15);
      }

      // Fallback if value still not set
      if (!normalize(el.value)) {
        setNativeValue(el, targetValue);
        dispatchStandardEvents(el, targetValue);
        triggerReactHandler(el, targetValue);
      }
      return true;
    }

    // Last-resort fallback
    setNativeValue(el, targetValue);
    dispatchStandardEvents(el, targetValue);
    triggerReactHandler(el, targetValue);
    return true;
  }

  function reapplyRecord(rec) {
    if (rec.el.tagName === 'SELECT') setSelectValue(rec.el, rec.value);
    else {
      setNativeValue(rec.el, rec.value);
      dispatchStandardEvents(rec.el, rec.value);
      triggerReactHandler(rec.el, rec.value);
    }
  }

  async function fillAll(profile) {
    if (!profile) return { filledCount: 0, filledFields: [], totalInputs: 0 };

    const elements = Array.from(document.querySelectorAll('input, select, textarea'));
    const filledRecords = [];
    const occurrence = {};

    const normalTasks = [];
    const dropdownTasks = [];
    const idNumberTasks = [];

    for (const el of elements) {
      if (!isVisible(el)) continue;
      if (el.type === 'checkbox' || el.type === 'radio' || el.type === 'file') continue;

      const descriptor = getDescriptor(el);
      const key = matchFieldKey(descriptor, el);
      if (!key) continue;

      const count = occurrence[key] || 0;
      occurrence[key] = count + 1;
      const lookupKey = count === 0 ? key : `p${count + 1}_${key}`;
      const value = profile[lookupKey];
      if (!value) continue;

      if (key === 'gender' || key === 'idType') {
        dropdownTasks.push({ el, key, lookupKey, value: String(value), index: count });
        continue;
      }

      if (key === 'idNumber') {
        idNumberTasks.push({ el, key, lookupKey, value: String(value), index: count });
        continue;
      }

      if (el.disabled) continue;
      normalTasks.push({ el, key, lookupKey, value: String(value) });
    }

    // Step 1: Normal text/select fields (instant, synchronous)
    for (const task of normalTasks) {
      let ok = false;
      if (task.el.tagName === 'SELECT') ok = setSelectValue(task.el, task.value);
      else ok = fillTextInput(task.el, task.value);
      if (ok) filledRecords.push({ el: task.el, key: task.lookupKey, value: task.value });
    }

    // Step 2: Custom dropdowns (fast polling, no fixed 300ms waits)
    for (const task of dropdownTasks) {
      const liveEls = getLiveElementsByKey(task.key);
      const liveEl = liveEls[task.index];
      if (!liveEl) continue;

      const ok = await selectCustomDropdown(liveEl, task.value, task.key);

      if (ok) filledRecords.push({ el: liveEl, key: task.lookupKey, value: task.value });
    }

    // Step 3: Photo ID Number — poll immediately every 25ms until unlocked, then fill
    if (idNumberTasks.length > 0) {
      for (const task of idNumberTasks) {
        let targetEl = task.el;

        for (let attempt = 0; attempt < 40; attempt++) {
          const allIdNumbers = getLiveElementsByKey('idNumber');
          targetEl = allIdNumbers[task.index] || null; // no fallback to [0]

          if (targetEl && !targetEl.disabled && !targetEl.readOnly) break;
          await sleep(25);
        }

        if (targetEl && !targetEl.disabled) {
          const wasReadOnly = targetEl.readOnly;
          if (wasReadOnly) targetEl.readOnly = false;

          const ok = fillTextInput(targetEl, task.value);
          if (wasReadOnly) targetEl.readOnly = true;

          if (ok) {
            filledRecords.push({ el: targetEl, key: task.lookupKey, value: task.value });
          }
        }
      }
    }

    // Step 4: Quick re-verify only if React reverted a value
    [120, 350].forEach(delay => {
      setTimeout(() => {
        for (const rec of filledRecords) {
          const isDropdown = rec.key.includes('gender') || rec.key.includes('idType');
          if (isDropdown) continue;

          if (rec.key.includes('idNumber')) {
            const freshIdNums = getLiveElementsByKey('idNumber');
            const match = rec.key.match(/^p(\d+)_/);
            const idx = match ? Number(match[1]) - 1 : 0;
            const freshEl = freshIdNums[idx]; // no fallback to [0]
            if (freshEl && !freshEl.disabled) {
              if (freshEl.value !== rec.value) {
                const wasRO = freshEl.readOnly;
                if (wasRO) freshEl.readOnly = false;
                fillTextInput(freshEl, rec.value);
                if (wasRO) freshEl.readOnly = true;
              }
            }
            continue;
          }

          if (rec.el && document.body.contains(rec.el) && !rec.el.disabled) {
            if (rec.el.value !== rec.value) {
              reapplyRecord(rec);
            }
          }
        }
      }, delay);
    });

    return {
      filledCount: filledRecords.length,
      filledFields: Array.from(new Set(filledRecords.map(r => r.key))),
      totalInputs: elements.length
    };
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.__TTD_AUTOFILL__ !== true) return;

    if (data.action === 'FILL') {
      fillAll(data.profile).then(result => {
        window.postMessage(
          {
            __TTD_AUTOFILL_RESULT__: true,
            filledCount: result.filledCount,
            filledFields: result.filledFields,
            totalInputs: result.totalInputs
          },
          '*'
        );
      });
    }
  });
})();