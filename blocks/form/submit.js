import { DEFAULT_THANK_YOU_MESSAGE, getSubmitBaseUrl } from './constant.js';

const pendingSubmissions = new WeakMap();

function scrollToFeedback(element) {
  element.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'center',
  });
}

function finishSubmission(form) {
  form.setAttribute('data-submitting', 'false');
  form.setAttribute('aria-busy', 'false');
  const { buttons = [], pending } = pendingSubmissions.get(form) || {};
  buttons.forEach(({ button, children, disabled }) => {
    button.replaceChildren(...children);
    button.disabled = disabled;
  });
  pending?.remove();
  pendingSubmissions.delete(form);
}

export function submitSuccess(e, form) {
  finishSubmission(form);
  const { payload } = e;
  const redirectUrl = form.dataset.redirectUrl || payload?.body?.redirectUrl;
  const thankYouMsg = form.dataset.thankYouMsg || payload?.body?.thankYouMessage;
  if (redirectUrl) {
    window.location.assign(encodeURI(redirectUrl));
  } else {
    let thankYouMessage = form.parentNode.querySelector('.form-message.success-message');
    if (!thankYouMessage) {
      thankYouMessage = document.createElement('div');
      thankYouMessage.className = 'form-message success-message';
    }
    thankYouMessage.setAttribute('role', 'status');
    thankYouMessage.setAttribute('tabindex', '-1');
    thankYouMessage.innerHTML = thankYouMsg || DEFAULT_THANK_YOU_MESSAGE;
    form.parentNode.insertBefore(thankYouMessage, form);
    thankYouMessage.focus({ preventScroll: true });
    scrollToFeedback(thankYouMessage);
    form.reset();
  }
}

export function submitFailure(e, form) {
  finishSubmission(form);
  let errorMessage = form.querySelector('.form-message.error-message');
  if (!errorMessage) {
    errorMessage = document.createElement('div');
    errorMessage.className = 'form-message error-message';
  }
  errorMessage.textContent = 'We could not submit your form. Your entries have been kept. Please try again.';
  errorMessage.setAttribute('role', 'alert');
  errorMessage.setAttribute('tabindex', '-1');
  form.prepend(errorMessage);
  errorMessage.focus({ preventScroll: true });
  scrollToFeedback(errorMessage);
}

function generateUnique() {
  return new Date().valueOf() + Math.random();
}

function isMultiCheckbox(fe) {
  if (fe.type !== 'checkbox' || !fe.name) return false;
  const group = fe.form?.elements?.[fe.name];
  return Boolean(group && typeof group.length === 'number' && group.length > 1);
}

function getFieldValue(fe, payload) {
  if (fe.type === 'radio') {
    return fe.form.elements[fe.name].value;
  } if (fe.type === 'checkbox') {
    if (!isMultiCheckbox(fe)) {
      return fe.checked;
    }
    if (payload[fe.name]) {
      if (fe.checked) {
        return `${payload[fe.name]},${fe.value}`;
      }
      return payload[fe.name];
    } if (fe.checked) {
      return fe.value;
    }
  } else if (fe.type !== 'file') {
    if (fe.name === 'tags') {
      return fe.value.split(',').map((tag) => tag.trim()).filter(Boolean).join(', ');
    }
    return fe.value;
  }
  return null;
}

function constructPayload(form) {
  const uniqueId = generateUnique();
  const payload = { __id__: uniqueId, id: uniqueId };
  [...form.elements].forEach((fe) => {
    if (fe.name && !fe.matches('button') && !fe.disabled && fe.tagName !== 'FIELDSET') {
      const value = getFieldValue(fe, payload);
      if (fe.closest('.repeat-wrapper')) {
        payload[fe.name] = payload[fe.name] ? `${payload[fe.name]},${value}` : value;
      } else {
        payload[fe.name] = value;
      }
    }
  });
  return { payload };
}

async function prepareRequest(form) {
  const { payload } = constructPayload(form);
  const headers = {
    'Content-Type': 'application/json',
    // eslint-disable-next-line comma-dangle
    'x-adobe-form-hostname': 'main--tech-council--aemsites.aem.live'
  };
  const body = { data: payload };
  let url;
  let baseUrl = getSubmitBaseUrl();
  if (!baseUrl) {
    // eslint-disable-next-line prefer-template
    baseUrl = 'https://forms.adobe.com/adobe/forms/af/submit/';
    url = baseUrl + btoa(`${form.dataset.action}.json`);
  } else {
    url = form.dataset.action;
  }
  return { headers, body, url };
}

async function submitDocBasedForm(form, captcha) {
  try {
    const { headers, body, url } = await prepareRequest(form, captcha);
    let token = null;
    if (captcha) {
      token = await captcha.getToken();
      body.data['g-recaptcha-response'] = token;
    }
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (response.ok) {
      submitSuccess(response, form);
    } else {
      const error = await response.text();
      throw new Error(error);
    }
  } catch (error) {
    submitFailure(error, form);
  }
}

export async function handleSubmit(e, form, captcha) {
  e.preventDefault();
  if (form.getAttribute('data-submitting') === 'true') return;
  const valid = form.checkValidity();
  if (valid) {
    form.querySelectorAll('.form-message').forEach((el) => el.remove());
    form.parentNode.querySelector('.success-message')?.remove();
    form.setAttribute('data-submitting', 'true');
    form.setAttribute('aria-busy', 'true');
    const buttons = [...form.querySelectorAll('button[type="submit"]')].map((button) => ({
      button, children: [...button.childNodes], disabled: button.disabled,
    }));
    buttons.forEach(({ button }) => {
      button.disabled = true;
      button.textContent = 'Submitting…';
    });
    const pending = document.createElement('div');
    pending.className = 'form-message pending-message';
    pending.setAttribute('role', 'status');
    pending.textContent = 'Submitting your form…';
    form.before(pending);
    pendingSubmissions.set(form, { buttons, pending });
    if (form.dataset.source === 'sheet') {
      await submitDocBasedForm(form, captcha);
    }
  } else {
    const firstInvalidEl = form.querySelector(':invalid:not(fieldset)');
    if (firstInvalidEl) {
      firstInvalidEl.focus({ preventScroll: true });
      scrollToFeedback(firstInvalidEl);
    }
  }
}
