import tippy from "tippy.js";
import "tippy.js/dist/tippy.css";
import "../css/tippy-theme.css";


export function initializeTooltips(container = document) {
  tippy(container.querySelectorAll('[data-tooltip]'), {
    content: (reference) => reference.dataset.tooltip,
    placement: 'bottom',
    arrow: true,
    theme: 'gatecraft',
    duration: [800-0],
  });
}