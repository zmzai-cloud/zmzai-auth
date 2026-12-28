import { BrandLockup } from "@zmzai/theme";
import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { LangToggle } from "./lang-toggle";

export function Topbar({
  children,
  locale = "zh",
}: {
  children?: ReactNode;
  locale?: Locale;
}) {
  return (
    <header className="topbar">
      <a className="identity" href="/">
        <BrandLockup logoSize={30} markSize={20} />
        <span>{locale === "en" ? "Account" : "账号中心"}</span>
      </a>
      <div className="flex items-center gap-3">
        <LangToggle locale={locale} />
        {children ?? (
          <a className="portal" href="https://zmzai.cloud">
            {locale === "en" ? "Website" : "访问官网"} <Arrow />
          </a>
        )}
      </div>
    </header>
  );
}

export function Arrow() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 19 18 6M6 6h12v12" />
    </svg>
  );
}

export function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      <svg className="clouds" viewBox="0 0 1440 470" preserveAspectRatio="none">
        <defs>
          <linearGradient id="mist" x2="0" y2="1">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor="#dceaff" />
          </linearGradient>
        </defs>
        <path
          fill="url(#mist)"
          opacity=".52"
          d="M0 0Q92 4 120 100Q204 56 252 153Q360 98 423 200Q500 180 568 264Q732 166 924 244Q1000 121 1111 164Q1158 74 1260 110Q1320 7 1440 23V470H0Z"
        />
        <path
          fill="url(#mist)"
          opacity=".8"
          d="M0 133Q88 95 144 197Q250 174 277 265Q367 229 430 304Q559 210 680 285Q818 242 945 304Q1040 211 1150 248Q1206 153 1304 188Q1349 114 1440 123V470H0Z"
        />
        <path
          fill="url(#mist)"
          d="M0 206Q55 205 86 260Q177 220 232 319Q326 289 385 363Q454 300 547 341Q617 291 697 347Q749 315 803 349Q872 326 939 371Q1049 267 1172 329Q1201 283 1266 288Q1340 207 1440 237V470H0Z"
        />
        <path
          fill="#fff"
          opacity=".79"
          d="M0 345Q117 266 237 401Q322 359 372 412Q480 354 572 416Q654 376 735 422Q788 385 833 409Q920 358 998 435Q1071 370 1163 401Q1233 330 1316 371Q1381 308 1440 320V470H0Z"
        />
      </svg>
      <svg className="flight" viewBox="0 0 420 230" fill="none">
        <path
          d="M-10 208C95 207 204 136 167 98C128 58 75 177 190 144Q259 125 300 74"
          stroke="#729bea"
          strokeWidth="2"
          strokeDasharray="5 7"
          strokeLinecap="round"
        />
        <path fill="#82afff" d="M259 51 399 8 331 116 311 71Z" />
        <path fill="#2453c5" d="M311 71 399 8 301 64 299 98Z" />
        <path fill="#467bf1" d="M259 51 399 8 301 64ZM311 71 399 8 331 116Z" />
        <path fill="#143997" d="M299 98 311 71 318 86Z" />
      </svg>
    </div>
  );
}
