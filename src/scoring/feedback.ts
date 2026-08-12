const SUCCESS = ['Great move!', 'You did it!', 'Wonderful!', 'Big energy!', 'Perfect!'];
const ENCOURAGE = ['Keep going!', 'Almost there!', 'Try a bigger move!', 'You are doing well!'];

let lastSuccess = -1;
let lastEncourage = -1;

export function getSuccessMessage(): string {
  let idx = Math.floor(Math.random() * SUCCESS.length);
  if (idx === lastSuccess) idx = (idx + 1) % SUCCESS.length;
  lastSuccess = idx;
  return SUCCESS[idx];
}

export function getEncourageMessage(): string {
  let idx = Math.floor(Math.random() * ENCOURAGE.length);
  if (idx === lastEncourage) idx = (idx + 1) % ENCOURAGE.length;
  lastEncourage = idx;
  return ENCOURAGE[idx];
}
