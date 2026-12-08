(() => {
  const copy = {
    en: {
      show:'Show password', hide:'Hide password', repeat:'Repeat password',
      minimum:'Use at least 8 characters.', mismatch:'Passwords do not match.',
      forgot:'Forgot your password?', resetTitle:'Password recovery', requestTitle:'Reset your password',
      completeTitle:'Set a new password', email:'Account email', newPassword:'New password',
      resetLength:'Use 8 to 256 characters.', send:'Send reset link', save:'Save password',
      again:'Request a new link', back:'Return to sign in',
      invalid:'This link has expired or has already been used. Request a new link.',
      limited:'Too many attempts. Wait and try again.', failed:'Something went wrong. Try again later.',
      network:'Connection error. Try again later.', sent:'If the account exists, we sent a password reset link.',
      changed:'Your password was changed. Sign in again.',
      unavailable:'Password recovery is temporarily unavailable. Please try again later.'
    },
    lt: {
      show:'Rodyti slaptažodį', hide:'Slėpti slaptažodį', repeat:'Pakartokite slaptažodį',
      minimum:'Naudokite bent 8 simbolius.', mismatch:'Slaptažodžiai nesutampa.',
      forgot:'Pamiršote slaptažodį?', resetTitle:'Slaptažodžio atkūrimas', requestTitle:'Atkurkite slaptažodį',
      completeTitle:'Nustatykite naują slaptažodį', email:'Paskyros el. paštas', newPassword:'Naujas slaptažodis',
      resetLength:'Naudokite nuo 8 iki 256 simbolių.', send:'Siųsti atkūrimo nuorodą', save:'Išsaugoti slaptažodį',
      again:'Paprašyti naujos nuorodos', back:'Grįžti ir prisijungti',
      invalid:'Nuoroda nebegalioja arba jau panaudota. Paprašykite naujos nuorodos.',
      limited:'Per daug bandymų. Palaukite ir bandykite dar kartą.', failed:'Nepavyko. Bandykite vėliau.',
      network:'Ryšio klaida. Bandykite vėliau.', sent:'Jei paskyra egzistuoja, išsiuntėme slaptažodžio atkūrimo nuorodą.',
      changed:'Slaptažodis pakeistas. Prisijunkite iš naujo.',
      unavailable:'Slaptažodžio atkūrimas laikinai nepasiekiamas. Pabandykite vėliau.'
    },
    es: {
      show:'Mostrar contraseña', hide:'Ocultar contraseña', repeat:'Repite la contraseña',
      minimum:'Usa al menos 8 caracteres.', mismatch:'Las contraseñas no coinciden.',
      forgot:'¿Has olvidado tu contraseña?', resetTitle:'Recuperación de contraseña', requestTitle:'Restablece tu contraseña',
      completeTitle:'Elige una nueva contraseña', email:'Correo electrónico de la cuenta', newPassword:'Nueva contraseña',
      resetLength:'Usa entre 8 y 256 caracteres.', send:'Enviar enlace de recuperación', save:'Guardar contraseña',
      again:'Solicitar un enlace nuevo', back:'Volver para iniciar sesión',
      invalid:'El enlace ha caducado o ya se ha utilizado. Solicita uno nuevo.',
      limited:'Demasiados intentos. Espera y vuelve a intentarlo.', failed:'Algo salió mal. Inténtalo más tarde.',
      network:'Error de conexión. Inténtalo más tarde.', sent:'Si la cuenta existe, hemos enviado un enlace de recuperación.',
      changed:'Se ha cambiado tu contraseña. Vuelve a iniciar sesión.',
      unavailable:'La recuperación de contraseña no está disponible temporalmente. Vuelve a intentarlo más tarde.'
    },
    de: {
      show:'Passwort anzeigen', hide:'Passwort ausblenden', repeat:'Passwort wiederholen',
      minimum:'Verwende mindestens 8 Zeichen.', mismatch:'Die Passwörter stimmen nicht überein.',
      forgot:'Passwort vergessen?', resetTitle:'Passwort zurücksetzen', requestTitle:'Setze dein Passwort zurück',
      completeTitle:'Lege ein neues Passwort fest', email:'E-Mail-Adresse des Kontos', newPassword:'Neues Passwort',
      resetLength:'Verwende 8 bis 256 Zeichen.', send:'Link zum Zurücksetzen senden', save:'Passwort speichern',
      again:'Neuen Link anfordern', back:'Zurück zur Anmeldung',
      invalid:'Dieser Link ist abgelaufen oder wurde bereits verwendet. Fordere einen neuen an.',
      limited:'Zu viele Versuche. Warte und versuche es erneut.', failed:'Ein Fehler ist aufgetreten. Versuche es später erneut.',
      network:'Verbindungsfehler. Versuche es später erneut.', sent:'Falls das Konto existiert, haben wir einen Link zum Zurücksetzen gesendet.',
      changed:'Dein Passwort wurde geändert. Melde dich erneut an.',
      unavailable:'Das Zurücksetzen des Passworts ist vorübergehend nicht verfügbar. Versuche es später erneut.'
    },
    ru: {
      show:'Показать пароль', hide:'Скрыть пароль', repeat:'Повторите пароль',
      minimum:'Используйте не менее 8 символов.', mismatch:'Пароли не совпадают.',
      forgot:'Забыли пароль?', resetTitle:'Восстановление пароля', requestTitle:'Восстановите пароль',
      completeTitle:'Задайте новый пароль', email:'Электронная почта аккаунта', newPassword:'Новый пароль',
      resetLength:'Используйте от 8 до 256 символов.', send:'Отправить ссылку для восстановления', save:'Сохранить пароль',
      again:'Запросить новую ссылку', back:'Вернуться ко входу',
      invalid:'Срок действия ссылки истёк или она уже использована. Запросите новую ссылку.',
      limited:'Слишком много попыток. Подождите и попробуйте снова.', failed:'Произошла ошибка. Попробуйте позже.',
      network:'Ошибка соединения. Попробуйте позже.', sent:'Если аккаунт существует, мы отправили ссылку для восстановления пароля.',
      changed:'Ваш пароль изменён. Войдите снова.',
      unavailable:'Восстановление пароля временно недоступно. Попробуйте позже.'
    }
  };

  const locale = () => Object.hasOwn(copy, document.documentElement.lang) ? document.documentElement.lang : 'lt';
  const t = key => copy[locale()][key];
  const eye = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/><path class="password-eye-slash" d="M4 3l16 18"/></svg>';

  function updateToggle(button, visible) {
    const label = t(visible ? 'hide' : 'show');
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.passwordVisible = String(visible);
  }

  function hide(root) {
    for (const button of root.querySelectorAll('[data-password-toggle]')) {
      document.getElementById(button.dataset.passwordToggle).type = 'password';
      updateToggle(button, false);
    }
  }

  function checkRegistration(form) {
    const password = form.querySelector('#regPassword');
    const confirmation = form.querySelector('#regPasswordConfirmation');
    const error = form.querySelector('#registrationPasswordError');
    const mismatch = confirmation.value !== '' && confirmation.value !== password.value;
    const message = mismatch ? t('mismatch') : '';
    confirmation.setCustomValidity(message);
    if (mismatch) confirmation.setAttribute('aria-invalid', 'true');
    else confirmation.removeAttribute('aria-invalid');
    if (error.textContent !== message) error.textContent = message;
    return confirmation.value !== '' && confirmation.value === password.value;
  }

  function updateLanguage() {
    for (const element of document.querySelectorAll('[data-password-copy]')) {
      const message = t(element.dataset.passwordCopy);
      if (message) element.textContent = element.tagName === 'TITLE' ? message + ' | RentInOrbit' : message;
    }
    for (const button of document.querySelectorAll('[data-password-toggle]')) {
      updateToggle(button, document.getElementById(button.dataset.passwordToggle).type === 'text');
    }
    const registration = document.getElementById('supplierRegisterForm');
    if (registration) checkRegistration(registration);
    for (const link of document.querySelectorAll('[data-password-reset-link]')) {
      const url = new URL(link.href, location.origin);
      url.searchParams.set('lang', locale());
      link.href = url.pathname + url.search;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    for (const button of document.querySelectorAll('[data-password-toggle]')) button.innerHTML = eye;
    updateLanguage();
  }, {once:true});
  document.addEventListener('rentinorbit:language-changed', updateLanguage);
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-password-toggle]');
    if (!button) return;
    const input = document.getElementById(button.dataset.passwordToggle);
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    updateToggle(button, visible);
  });
  document.addEventListener('reset', event => {
    hide(event.target);
    if (event.target.id !== 'supplierRegisterForm') return;
    const confirmation = event.target.querySelector('#regPasswordConfirmation');
    confirmation.setCustomValidity('');
    confirmation.removeAttribute('aria-invalid');
    event.target.querySelector('#registrationPasswordError').textContent = '';
  });
  function checkPasswordFields(event) {
    if (['regPassword', 'regPasswordConfirmation'].includes(event.target.id)) checkRegistration(event.target.form);
  }
  document.addEventListener('input', checkPasswordFields);
  document.addEventListener('change', checkPasswordFields);
  window.RentInOrbitPasswords = {t, hide, checkRegistration};
})();
