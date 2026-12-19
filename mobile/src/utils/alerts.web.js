export const Alert = {
  alert(title, message, actions = []) {
    const copy = [title, message].filter(Boolean).join('\n\n');
    const cancel = actions.find(action => action.style === 'cancel');
    const confirm = actions.find(action => action.style !== 'cancel');
    if (!cancel || !confirm) {
      window.alert(copy);
      confirm?.onPress?.();
      return;
    }
    if (window.confirm(copy + '\n\n' + confirm.text + '?')) confirm.onPress?.();
    else cancel.onPress?.();
  }
};
