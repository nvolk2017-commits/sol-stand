// Stage 7: how to put SÕL on the Home Screen, for the browser actually in use.
// Pure function of the user agent so it can be unit-tested.
const SHARE='<svg class="share-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
const HOME='«На экран „Домой“»';

export function detectBrowser({ua='',platform='',touchPoints=0}={}){
  const ios=!/Android/i.test(ua)&&(/iPad|iPhone|iPod/.test(ua)||(platform==='MacIntel'&&touchPoints>1));
  const android=/Android/i.test(ua);
  const inApp=/Instagram|FBAN|FBAV|FB_IAB|Telegram|VKClient|vkontakte|Line\/|MicroMessenger|WhatsApp/i.test(ua);
  const browser=inApp?'inapp':/YaBrowser|YaSearchBrowser|YandexSearch/i.test(ua)?'yandex':/EdgiOS|EdgA|Edg\//.test(ua)?'edge':/FxiOS|Firefox/.test(ua)?'firefox'
    :/SamsungBrowser/.test(ua)?'samsung':/OPiOS|OPR\/|OPT\//.test(ua)?'opera':/CriOS|Chrome\//.test(ua)?'chrome':/Safari/.test(ua)?'safari':'other';
  return {platform:ios?'ios':android?'android':'desktop',browser};
}

const NAMES={safari:'Safari',chrome:'Chrome',firefox:'Firefox',edge:'Edge',yandex:'Яндекс Браузер',opera:'Opera',samsung:'Samsung Internet'};

/** {title, steps: html[], note?} — steps are static trusted html. */
export function installGuide(info){
  const {platform,browser}=info;
  if(platform==='ios'){
    const title='Установите SÕL на iPhone';
    const fallback='Если такого пункта нет — откройте solprivate.ru в Safari и сделайте то же там.';
    switch(browser){
      case 'safari':return {title,steps:[`Нажмите «Поделиться» ${SHARE} — внизу экрана (если ее не видно, сначала нажмите «⋯»).`,`Выберите ${HOME}.`,'Нажмите «Добавить».']};
      case 'chrome':return {title,steps:[`Нажмите «Поделиться» ${SHARE} в адресной строке справа.`,`Выберите ${HOME} (если не видно — «Еще»).`,'Нажмите «Добавить».'],note:fallback};
      case 'firefox':return {title,steps:['Нажмите меню ☰ внизу экрана.',`«Поделиться» → ${HOME}.`,'Нажмите «Добавить».'],note:fallback};
      case 'edge':return {title,steps:['Нажмите «⋯» внизу экрана.',`«Поделиться» → ${HOME}.`,'Нажмите «Добавить».'],note:fallback};
      case 'yandex':case 'opera':return {title,steps:[`Откройте меню ${NAMES[browser]} (☰ или ⋮).`,`«Поделиться» → ${HOME}.`,'Нажмите «Добавить».'],note:fallback};
      case 'inapp':return {title,steps:['Это встроенный браузер приложения: нажмите «⋯» и выберите «Открыть в Safari» (или в браузере).',`Там нажмите «Поделиться» ${SHARE} → ${HOME}.`]};
      default:return {title,steps:[`Откройте solprivate.ru в Safari.`,`«Поделиться» ${SHARE} → ${HOME} → «Добавить».`]};
    }
  }
  if(platform==='android'){
    const title='Установите SÕL на телефон',apk='/android/sol.apk';
    switch(browser){
      case 'chrome':return {title,steps:['Нажмите меню ⋮ справа вверху.','Выберите «Установить приложение» или «Добавить на главный экран».'],apk};
      case 'samsung':return {title,steps:['Нажмите меню ☰ внизу экрана.','«Добавить страницу на» → «Главный экран».'],apk};
      case 'yandex':return {title,steps:['Нажмите меню ⋮ рядом с адресной строкой.','Выберите «Добавить ярлык» или «Установить приложение».'],apk};
      case 'firefox':return {title,steps:['Нажмите меню ⋮.','Выберите «Установить» или «Добавить на главный экран».'],apk};
      case 'edge':case 'opera':return {title,steps:[`Откройте меню ${NAMES[browser]}.`,'Выберите «Установить приложение» или «Добавить на главный экран».'],apk};
      case 'inapp':return {title,steps:['Это встроенный браузер приложения: нажмите ⋮ и выберите «Открыть в браузере».','Там: меню → «Установить приложение».'],apk};
      default:return {title,steps:['Откройте меню браузера.','Выберите «Установить приложение» или «Добавить на главный экран».'],apk};
    }
  }
  return {title:'Установите SÕL на телефон',steps:['Откройте solprivate.ru на телефоне: на iPhone — «Поделиться» → «На экран „Домой“», на Android — меню → «Установить приложение».']};
}
