// Static-page counterpart of the non-native and disabled handling in button-behavior.tsx.
// The specimen is plain HTML without a build step, so this script wires the same behavior by hand.
(function () {
  var PART = '[data-uih-part="button"]';

  function isInactive(element) {
    return element.getAttribute('aria-disabled') === 'true';
  }

  function nonNativeTarget(event) {
    var element = event.target.closest(PART);
    return element && element.tagName !== 'BUTTON' && element.getAttribute('role') === 'button' ? element : null;
  }

  // A focusable-disabled button stays in the tab order but must not react to clicks.
  document.addEventListener(
    'click',
    function (event) {
      var element = event.target.closest(PART);
      if (element && isInactive(element)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  document.addEventListener('keydown', function (event) {
    var element = nonNativeTarget(event);
    if (!element || isInactive(element) || event.repeat) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      element.click();
    } else if (event.key === ' ') {
      event.preventDefault();
      element.dataset.pressed = '';
    }
  });

  document.addEventListener('keyup', function (event) {
    var element = nonNativeTarget(event);
    if (!element || event.key !== ' ' || !('pressed' in element.dataset)) return;
    delete element.dataset.pressed;
    element.click();
  });

  // The pressed mark is released when focus leaves while Space is still down.
  document.addEventListener(
    'blur',
    function (event) {
      if (event.target instanceof HTMLElement && event.target.dataset.pressed !== undefined) {
        delete event.target.dataset.pressed;
      }
    },
    true
  );
})();
