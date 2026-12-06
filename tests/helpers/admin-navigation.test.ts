import { afterEach, describe, expect, test } from "bun:test";
import { createRenderer, defineComponent, h, markRaw, nextTick } from "vue";

import { useAdminNavigation } from "@fe-admin/composables/admin-navigation";

const descriptors = new Map<string, PropertyDescriptor | undefined>();
let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
  for (const [key, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
  descriptors.clear();
});

const setup = (mobile = true) => {
  const documentState: { activeElement: ElementStub | null } = {
    activeElement: null,
  };
  class ElementStub {
    isConnected = true;
    items: ElementStub[] = [];
    focus() {
      documentState.activeElement = this;
    }
    contains(value: ElementStub | null) {
      return value === this || this.items.includes(value!);
    }
    querySelectorAll() {
      return this.items;
    }
    querySelector() {
      return this.items[0] ?? null;
    }
  }
  class MediaStub extends EventTarget {
    matches = mobile;
    resize(matches: boolean) {
      this.matches = matches;
      this.dispatchEvent(new Event("change"));
    }
  }
  const media = new MediaStub();
  const target = Object.assign(new EventTarget(), { matchMedia: () => media });
  for (const [key, value] of Object.entries({
    window: target,
    document: documentState,
    HTMLElement: ElementStub,
  })) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const renderer = createRenderer<object, object>({
    createElement: () => ({}),
    createText: () => ({}),
    createComment: () => ({}),
    insert: () => {},
    remove: () => {},
    setText: () => {},
    setElementText: () => {},
    parentNode: () => null,
    nextSibling: () => null,
    patchProp: () => {},
  });
  let navigation: ReturnType<typeof useAdminNavigation> | undefined;
  const app = renderer.createApp(
    defineComponent({
      setup() {
        navigation = useAdminNavigation();
        return () => h("div");
      },
    })
  );
  app.mount({});
  unmount = () => app.unmount();
  const panel = markRaw(new ElementStub());
  const trigger = new ElementStub();
  const first = new ElementStub();
  const last = new ElementStub();
  panel.items = [first, last];
  navigation!.sidebar.value = panel as unknown as HTMLElement;
  trigger.focus();
  const key = (value: string, shiftKey = false) => {
    const event = new Event("keydown", { cancelable: true });
    Object.defineProperties(event, {
      key: { value },
      shiftKey: { value: shiftKey },
    });
    target.dispatchEvent(event);
    return event;
  };
  return {
    navigation: navigation!,
    media,
    documentState,
    first,
    last,
    trigger,
    key,
  };
};

describe("admin mobile navigation", () => {
  test("opens on mobile, moves focus and closes with Escape", async () => {
    const { navigation, documentState, first, trigger, key } = setup();
    navigation.toggleMenu();
    await nextTick();
    expect(navigation.isMenuOpen.value).toBe(true);
    expect(documentState.activeElement).toBe(first);
    expect(key("Escape").defaultPrevented).toBe(true);
    await nextTick();
    expect(navigation.isMenuOpen.value).toBe(false);
    expect(documentState.activeElement).toBe(trigger);
  });

  test("keeps keyboard focus inside the open drawer", async () => {
    const { navigation, documentState, first, last, key } = setup();
    navigation.toggleMenu();
    await nextTick();
    first.focus();
    expect(key("Tab", true).defaultPrevented).toBe(true);
    expect(documentState.activeElement).toBe(last);
    expect(key("Tab").defaultPrevented).toBe(true);
    expect(documentState.activeElement).toBe(first);
  });

  test("resets the drawer when moving between mobile and desktop", async () => {
    const { navigation, media } = setup();
    navigation.toggleMenu();
    await nextTick();
    media.resize(false);
    expect(navigation.isMobile.value).toBe(false);
    expect(navigation.isMenuOpen.value).toBe(false);
    navigation.toggleMenu();
    expect(navigation.isMenuOpen.value).toBe(false);
    media.resize(true);
    expect(navigation.isMenuOpen.value).toBe(false);
  });

  test("removes keyboard and viewport handlers when leaving the layout", async () => {
    const { navigation, media, key } = setup();
    navigation.toggleMenu();
    await nextTick();
    unmount?.();
    unmount = undefined;
    expect(key("Escape").defaultPrevented).toBe(false);
    media.resize(false);
    expect(navigation.isMobile.value).toBe(true);
  });
});
