import { useState } from "react";
import { RTL } from "../story/lang";

export function Architecture() {
  const [gsm,setGsm] = useState(false);
  return <div className="architecture">
    <div className="routes">
      {["Gateway", "GSM"].map((label,i) => <button key={label} aria-pressed={gsm === !!i} onClick={() => setGsm(!!i)}>{label}</button>)}
    </div>
    <strong>{RTL ? "سرور ساناو" : "SANAW server"}</strong>
    {gsm ? <><small>↕ MQTT / GSM</small><strong>GSM AP · 30603</strong></> :
      <><small>↕ TCP</small><strong>Gateway · 84</strong><small>↕ Ethernet / LoRa</small><strong>AP · 85</strong></>}
    <small>↕ RS485</small>
    <div className="nodes"><span>DHT22 · 96</span><span>Relay · 88</span><span>Power · 86</span></div>
  </div>;
}
