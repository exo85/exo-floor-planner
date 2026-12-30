/** The round picture of somebody: a photo, an icon or letters. */
import { css, html, type TemplateResult } from "lit";
import {
  mdiAccount,
  mdiAccountStar,
  mdiBabyFaceOutline,
  mdiCat,
  mdiDog,
  mdiFaceMan,
  mdiFaceWoman,
  mdiHeart,
  mdiHumanCane,
  mdiHumanChild,
  mdiStar,
} from "@mdi/js";
import type { PersonIcon } from "../core/types.ts";
import { iconPath } from "../ui/icons.ts";
import type { PersonNow } from "./model.ts";

const PERSON_PATHS: Readonly<Record<PersonIcon, string>> = {
  person: mdiAccount,
  man: mdiFaceMan,
  woman: mdiFaceWoman,
  child: mdiHumanChild,
  baby: mdiBabyFaceOutline,
  elder: mdiHumanCane,
  guest: mdiAccountStar,
  cat: mdiCat,
  dog: mdiDog,
  star: mdiStar,
  heart: mdiHeart,
};

export const avatar = ({ color, ink, icon, picture, initials }: PersonNow): TemplateResult =>
  html`<span class="avatar" style=${`--color:${color};--ink:${ink}`} aria-hidden="true"
    >${
      picture
        ? html`<img src=${picture} alt="" draggable="false" />`
        : icon
          ? iconPath(PERSON_PATHS[icon])
          : initials
    }</span
  >`;

export const avatarStyles = css`
  .avatar {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    box-sizing: border-box;
    overflow: hidden;
    border: 2px solid var(--color);
    border-radius: 50%;
    background: var(--color);
    color: var(--ink);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.02em;
    line-height: 1;
    user-select: none;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
  }
  .avatar svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
  }
`;
