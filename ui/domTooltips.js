import tippy from "tippy.js";
import "tippy.js/dist/tippy.css";
import "../css/tippy-theme.css";


const commonConfig = {
  content: (reference) => reference.dataset.tooltip,
  arrow: true,
  theme: 'gatecraft',
  duration: [800-0],
}

export function initializeTooltips(container = document) {
  tippy(container.querySelectorAll('.tooltip-bottom[data-tooltip]'), {
    ...commonConfig,
    placement: 'bottom',
  });

  tippy(container.querySelectorAll('.tooltip-right[data-tooltip]'), {
    ...commonConfig,
    placement: 'right',
  });
}