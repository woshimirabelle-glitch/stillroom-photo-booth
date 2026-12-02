// Each entry page declares its language before these modules load.
export function t(zh,en){
  return document.documentElement.lang.toLowerCase().split('-')[0]==='en'?en:zh;
}
