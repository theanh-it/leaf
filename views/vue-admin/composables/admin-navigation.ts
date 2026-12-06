import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const MOBILE_QUERY = "(max-width: 1023px)";
const FOCUSABLE = "a[href], button:not(:disabled), [tabindex='0']";

export const useAdminNavigation = () => {
  const isMobile = ref(false);
  const isMenuOpen = ref(false);
  const sidebar = ref<HTMLElement | null>(null);
  let media: MediaQueryList | undefined;
  let previousFocus: HTMLElement | null = null;

  const closeMenu = () => {
    isMenuOpen.value = false;
  };

  const toggleMenu = () => {
    if (!isMobile.value) return;
    if (!isMenuOpen.value) {
      previousFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    isMenuOpen.value = !isMenuOpen.value;
  };

  const syncViewport = () => {
    isMobile.value = media?.matches ?? false;
    closeMenu();
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (!isMobile.value || !isMenuOpen.value || !sidebar.value) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key !== "Tab") return;
    const items = Array.from(
      sidebar.value.querySelectorAll<HTMLElement>(FOCUSABLE)
    );
    const first = items[0] ?? sidebar.value;
    const last = items[items.length - 1] ?? sidebar.value;
    const active = document.activeElement;
    if (!sidebar.value.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (
      event.shiftKey &&
      (active === first || active === sidebar.value)
    ) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (active === last || active === sidebar.value)
    ) {
      event.preventDefault();
      first.focus();
    }
  };

  watch(
    isMenuOpen,
    (open) => {
      if (open && isMobile.value) {
        const first = sidebar.value?.querySelector<HTMLElement>(FOCUSABLE);
        (first ?? sidebar.value)?.focus();
      } else if (isMobile.value && previousFocus?.isConnected) {
        previousFocus.focus();
      }
    },
    { flush: "post" }
  );

  onMounted(() => {
    media = window.matchMedia(MOBILE_QUERY);
    syncViewport();
    media.addEventListener("change", syncViewport);
    window.addEventListener("keydown", handleKeydown);
  });

  onBeforeUnmount(() => {
    media?.removeEventListener("change", syncViewport);
    window.removeEventListener("keydown", handleKeydown);
  });

  return { isMobile, isMenuOpen, sidebar, toggleMenu, closeMenu };
};
