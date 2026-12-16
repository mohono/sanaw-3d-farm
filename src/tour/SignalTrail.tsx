import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { local } from "../story/lang";

// Connect the projected field pin to the near edge of the live reading.
// The same clock drives the packet, cabinet route, widgets and equipment.
export function SignalTrail({ time, value }: { time: number; value: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const reverse = time >= 4.8 && time < 7;
  const progress = time < 3.5 ? (time - 0.8) / 2.7 : reverse ? 1 - (time - 4.8) / 2.2 : (time - 7) / 2;
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    function draw() {
      const vista = document.querySelector(".vista")?.getBoundingClientRect();
      const badge = document.querySelector(".arrival")?.getBoundingClientRect();
      const pin = document.querySelector(".device-pin:not([hidden])")?.getBoundingClientRect();
      if (!el || !vista || !badge) return;
      const vertical = badge.top >= vista.bottom;
      el.style.visibility = badge.bottom < 0 || badge.top > innerHeight ? "hidden" : "visible";
      const sx = pin ? pin.left + pin.width / 2 : vista.left + vista.width / 2;
      const sy = pin ? pin.bottom + 32 : vista.top + vista.height * 0.5;
      const x = vertical ? badge.left + badge.width / 2 : badge.left > vista.left ? badge.left : badge.right;
      const y = vertical ? badge.top : badge.top + badge.height / 2;
      const path = el.querySelector("path")!;
      path.setAttribute(
        "d",
        `M${sx} ${sy} Q${vertical ? sx : (sx + x) / 2} ${vertical ? (sy + y) / 2 : Math.min(y, sy) - 40} ${x} ${y}`,
      );
      const point = path.getPointAtLength(path.getTotalLength() * progress);
      el.querySelector("g")!.style.transform = `translate(${point.x}px,${point.y}px)`;
      const label = el.querySelector("text")!;
      label.setAttribute("x", String(sx));
      label.setAttribute("y", String(sy - 22));
      label.style.display = pin ? "none" : "";
    }
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [time, progress]);
  return createPortal(
    <svg className="signal-trail" ref={svg} aria-hidden="true" color={reverse ? "#ffbd50" : "#52ffbb"}>
      <path fill="none" stroke="currentColor" strokeDasharray="4 6" strokeWidth="2" />
      <g>
        <circle r="13" fill="currentColor" opacity=".32" />
        <circle r="6" fill="currentColor" stroke="white" strokeWidth="2" />
      </g>
      <text
        textAnchor="middle"
        fill="white"
        stroke="#103d36"
        strokeWidth="5"
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {local(value)}
      </text>
    </svg>,
    document.body,
  );
}
