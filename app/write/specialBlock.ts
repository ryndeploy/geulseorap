// 특수 블록을 에디터에 넣는 부품. 글처럼 고치지 않고, "고치기"를 눌러 창에서 고쳐요.
import { Node, mergeAttributes } from "@tiptap/core";
import { DOMSerializer } from "@tiptap/pm/model";
import { blockSpec, blockText, isKind, normalize, type BlockData, type Kind } from "./blocks";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    specialBlock: {
      insertSpecialBlock: (kind: Kind, data: BlockData) => ReturnType;
    };
  }
}

// "고치기"를 누르면 문서에 이 이름의 알림을 보내요. 에디터 화면이 받아서 고치는 창을 열어요.
export const SB_EDIT_EVENT = "geulseorap-sb-edit";

export const SpecialBlock = Node.create({
  name: "specialBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      kind: {
        default: "quote",
        parseHTML: (el) => {
          const k = el.getAttribute("data-sb");
          return isKind(k) ? k : "quote";
        },
        renderHTML: () => ({}),
      },
      data: {
        default: null,
        parseHTML: (el) => normalize(el.getAttribute("data-sb-data") ?? ""),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-sb]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const kind = node.attrs.kind as Kind;
    const spec = blockSpec(kind, normalize(node.attrs.data));
    if (Array.isArray(spec) && spec[1] && typeof spec[1] === "object") {
      spec[1] = mergeAttributes(HTMLAttributes, spec[1] as Record<string, unknown>);
    }
    return spec;
  },

  renderText({ node }) {
    return blockText(node.attrs.kind as Kind, normalize(node.attrs.data));
  },

  addCommands() {
    return {
      insertSpecialBlock:
        (kind, data) =>
        ({ chain, state }) => {
          const $to = state.selection.$to;
          const atEnd = ($to.depth === 0 ? $to.pos : $to.after(1)) >= state.doc.content.size;
          const content = [{ type: this.name, attrs: { kind, data } }, ...(atEnd ? [{ type: "paragraph" }] : [])];
          return chain().insertContent(content).run();
        },
    };
  },

  addNodeView() {
    return ({ node: first, getPos }) => {
      let node = first;
      const dom = document.createElement("div");
      dom.className = "sb-wrap";
      dom.contentEditable = "false";
      const draw = () => {
        const { dom: inner } = DOMSerializer.renderSpec(document, blockSpec(node.attrs.kind as Kind, normalize(node.attrs.data)));
        dom.replaceChildren(inner, button);
      };
      const edit = () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (typeof pos === "number") document.dispatchEvent(new CustomEvent<number>(SB_EDIT_EVENT, { detail: pos }));
      };
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sb-edit";
      button.textContent = "고치기";
      button.addEventListener("mousedown", (e) => e.preventDefault());
      button.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        edit();
      });
      dom.addEventListener("dblclick", (e) => {
        e.preventDefault();
        edit();
      });
      draw();
      return {
        dom,
        update: (next) => {
          if (next.type !== node.type) return false;
          const changed = next.attrs.kind !== node.attrs.kind || JSON.stringify(next.attrs.data) !== JSON.stringify(node.attrs.data);
          node = next;
          if (changed) draw();
          return true;
        },
        selectNode: () => dom.classList.add("sb-selected"),
        deselectNode: () => dom.classList.remove("sb-selected"),
        stopEvent: (e) => e.target instanceof HTMLElement && !!e.target.closest(".sb-edit"),
        ignoreMutation: () => true,
      };
    };
  },
});
