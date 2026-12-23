let studioId = '';
let refreshing = null;
let expired = () => {};
export const setStudio = id => { studioId = id; };
export const onExpired = fn => { expired = fn; };
export const scoped = path => `/studios/${encodeURIComponent(studioId)}${path}`;
const csrf = () => document.cookie.split('; ').find(x => x.startsWith('__Host-sol_csrf='))?.split('=').slice(1).join('=') || '';
async function refreshSession(){
  const rotate=async()=>{
    // Another tab may have refreshed the shared cookies while this request waited.
    if(studioId){
      try{await api(scoped('/session'),{retry:false,quietAuth:true});return;}
      catch(error){if(error.status!==401)throw error;}
    }
    await api('/auth/refresh',{method:'POST',retry:false,quietAuth:true});
  };
  if(navigator.locks?.request)return navigator.locks.request('sol-session-refresh',rotate);
  // Never race a single-use refresh token in browsers without an origin-wide lock.
  throw new ApiError('Для безопасного продления сессии войдите снова или обновите браузер.','SESSION_REFRESH_UNSUPPORTED',401);
}
export class ApiError extends Error { constructor(message, code, status, fields) { super(message); this.code = code; this.status = status; this.fields = fields; } }
const messages = {
  INVALID_CREDENTIALS:'Проверьте почту и пароль.', RATE_LIMITED:'Слишком много попыток. Подождите несколько минут.',
  FORBIDDEN:'Недостаточно прав для этого действия.', PERMISSION_DENIED:'Недостаточно прав для этого действия.',
  AUTH_REQUIRED:'Войдите в аккаунт, чтобы продолжить.', SESSION_EXPIRED:'Сессия истекла. Войдите снова.',
  BOOKING_CONFLICT:'Это время уже занято. Выберите другой интервал.', SLOT_UNAVAILABLE:'Это время больше недоступно. Выберите другое.',
  BOOKING_CHANGED:'Бронирование уже изменилось. Откройте его заново и проверьте данные.', CHANGE_CUTOFF:'Изменение этой аренды уже недоступно по правилам студии. Напишите администратору.',
  VERSION_CONFLICT:'Бронирование уже изменилось. Откройте его заново и проверьте данные.',
  QUOTE_CHANGED:'Тариф изменился. Выберите время ещё раз и проверьте новую стоимость.',
  POLICY_CHANGED:'Условия отмены изменились. Откройте отмену ещё раз и проверьте расчёт.',
  IDEMPOTENCY_CONFLICT:'Запрос уже отправлен с другими данными. Откройте бронирование заново.',
  VALIDATION_FAILED:'Проверьте заполнение полей.', NOT_FOUND:'Запись не найдена или недоступна.',
  INVITATION_EXPIRED:'Срок действия ссылки истёк. Попросите администратора выдать новую.',
  INVITATION_INVALID:'Ссылка уже использована или недействительна.',
  REGISTRATION_LINK_INVALID:'Ссылка для регистрации уже закрыта, истекла или исчерпала лимит.',
  ACCOUNT_EXISTS:'Этот адрес уже зарегистрирован. Войдите или попросите администратора выдать ссылку восстановления.',
  CSRF_INVALID:'Сессия изменилась. Обновите страницу и повторите действие.',
};
// 13.10.2026: a request never waits forever — a hung server would otherwise
// freeze the screen and stop every later update.
const TIMEOUT_MS = {GET:20000, write:30000, payment:60000, upload:60000};
function withTimeout(signal, ms){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new DOMException('Timeout','TimeoutError')),ms);
  if(signal){if(signal.aborted)controller.abort(signal.reason);else signal.addEventListener('abort',()=>controller.abort(signal.reason),{once:true});}
  return {signal:controller.signal,done:()=>clearTimeout(timer),timedOut:()=>controller.signal.aborted&&!signal?.aborted};
}
const NO_ANSWER='Сервер студии не отвечает. Проверьте интернет и повторите через минуту. Если вы что-то сохраняли или оплачивали, сначала проверьте, не прошло ли действие.';
// The refresh rotates a single-use token: cutting it short would lose the new
// cookies and the next attempt would end the session, so it waits for the server.
const limitFor=(path,method)=>path==='/auth/refresh'?0:path.endsWith('/online-payments')?TIMEOUT_MS.payment:method==='GET'?TIMEOUT_MS.GET:TIMEOUT_MS.write;
export async function api(path, {method='GET', body, retry=true, quietAuth=false, signal}={}) {
  if (!navigator.onLine) throw new ApiError('Нет подключения. Изменения не отправлены. Подключитесь к интернету и повторите.', 'OFFLINE', 0);
  const headers = {Accept:'application/json'};
  if (body !== undefined) headers['Content-Type']='application/json';
  if (method !== 'GET') headers['X-CSRF-Token']=decodeURIComponent(csrf());
  const ms=limitFor(path,method),limit=ms?withTimeout(signal,ms):{signal,done:()=>{},timedOut:()=>false};
  // The timer covers the whole answer, body included: a stalled body must not hang the screen either.
  try {
    let response;
    try { response = await fetch(`/api/v1${path}`, {method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store',signal:limit.signal}); }
    catch (e) { if(limit.timedOut()) throw new ApiError(NO_ANSWER,'TIMEOUT',0); if(e.name==='AbortError') throw e; throw new ApiError('Не удалось получить ответ сервера. Проверьте подключение и повторите.', 'NETWORK',0); }
    if (response.status===401 && retry && !path.startsWith('/auth/') && !path.startsWith('/invitations/')) {
      limit.done();
      try {
        refreshing ||= refreshSession().finally(()=>{refreshing=null;});
        await refreshing;
        return api(path,{method,body,retry:false,quietAuth,signal});
      } catch (error) { if (error.status===0) throw error; if(!quietAuth) expired(); }
    }
    if(response.status===204) return null;
    let data;
    try { data=await response.json(); } catch { if(limit.timedOut()) throw new ApiError(NO_ANSWER,'TIMEOUT',0); throw new ApiError('Сервер вернул неожиданный ответ. Повторите позже.','INVALID_RESPONSE',response.status); }
    if(!response.ok) {
      if(response.status===401&&!quietAuth) expired();
      throw new ApiError(messages[data.code] || data.message || 'Не удалось выполнить действие. Повторите позже.',data.code,response.status,data.fields);
    }
    return data;
  } finally { limit.done(); }
}
// ТЗ 27.11.2026: a trainer document (photo or PDF) as the raw request body.
export async function uploadFile(path, file, retry=true){
  if (!navigator.onLine) throw new ApiError('Нет подключения. Файл не отправлен.', 'OFFLINE', 0);
  let response;
  const limit=withTimeout(null,TIMEOUT_MS.upload);
  try { response = await fetch(`/api/v1${path}`, {method:'POST',headers:{Accept:'application/json','Content-Type':file.type,'X-CSRF-Token':decodeURIComponent(csrf())},body:file,credentials:'same-origin',cache:'no-store',signal:limit.signal}); }
  catch { limit.done(); throw new ApiError('Не удалось отправить файл. Проверьте подключение и повторите.', 'NETWORK', 0); }
  if (response.status===401 && retry) { limit.done(); await api(scoped('/session')); return uploadFile(path, file, false); }
  const data = await response.json().catch(()=>({}));limit.done();
  if (!response.ok) throw new ApiError(data.message || 'Не удалось сохранить файл.', data.code, response.status, data.fields);
  return data;
}
// Stage 10b: a JPEG photo as the raw request body (session refreshed once on 401).
export async function uploadJpeg(path, blob, retry=true){
  if (!navigator.onLine) throw new ApiError('Нет подключения. Фото не отправлено.', 'OFFLINE', 0);
  let response;
  const limit=withTimeout(null,TIMEOUT_MS.upload);
  try { response = await fetch(`/api/v1${path}`, {method:'PUT',headers:{Accept:'application/json','Content-Type':'image/jpeg','X-CSRF-Token':decodeURIComponent(csrf())},body:blob,credentials:'same-origin',cache:'no-store',signal:limit.signal}); }
  catch { limit.done(); throw new ApiError('Не удалось отправить фото. Проверьте подключение и повторите.', 'NETWORK', 0); }
  if (response.status===401 && retry) { limit.done(); await api(scoped('/session')); return uploadJpeg(path, blob, false); }
  const data = await response.json().catch(()=>({}));limit.done();
  if (!response.ok) throw new ApiError(data.message || 'Не удалось сохранить фото.', data.code, response.status, data.fields);
  return data;
}
