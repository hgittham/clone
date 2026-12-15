"use client";
import { useEffect, useState } from "react";

export function Greeting({ name }: { name: string }) {
  const [g, setG] = useState("Hello");
  useEffect(() => {
    const h = new Date().getHours();
    setG(h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
  }, []);
  return <>{g}, {name}.</>;
}
