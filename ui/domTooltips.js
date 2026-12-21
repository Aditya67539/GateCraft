import tippy from "tippy.js";
import "tippy.js/dist/tippy.css";
import "../css/tippy-theme.css";


const commonConfig = {
  content: (reference) => reference.dataset.tooltip,
  arrow: true,
  theme: 'gatecraft',
  duration: [800, 0],
}

function attachTooltips(elements, placement) {
  const uninitialized = Array.from(elements).filter((el) => !el._tippy);
  if (uninitialized.length === 0) return;

  tippy(uninitialized, {
    ...commonConfig,
    placement,
  });
}

export function initializeTooltips(container = document) {
  attachTooltips(container.querySelectorAll('.tooltip-bottom[data-tooltip]'), 'bottom');
  attachTooltips(container.querySelectorAll('.tooltip-right[data-tooltip]'), 'right');
}

export function destroyTooltips(container) {
  container.querySelectorAll('[data-tooltip]').forEach((el) => {
    el._tippy?.destroy();
  });
}