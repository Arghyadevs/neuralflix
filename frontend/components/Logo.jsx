"use client";

import Image from "next/image";
import { motion } from "framer-motion";

export default function Logo({ size = "md", withText = true, className = "" }) {
  const dimensions = {
    sm: { img: 28, text: "text-base", gap: "gap-2" },
    md: { img: 36, text: "text-xl", gap: "gap-2.5" },
    lg: { img: 56, text: "text-3xl", gap: "gap-3.5" },
  }[size] || { img: 36, text: "text-xl", gap: "gap-2.5" };

  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      transition={{ type: "spring", stiffness: 400, damping: 20 }}
      className={`inline-flex items-center ${dimensions.gap} cursor-pointer select-none group ${className}`}
    >
      {/* Glowing Logo Icon */}
      <div className="relative flex-shrink-0">
        <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-accent-cyan via-accent-purple to-pink-500 opacity-40 blur-sm group-hover:opacity-80 transition-opacity duration-300" />
        <div
          className="relative rounded-xl overflow-hidden border border-accent-cyan/40 bg-[#0a0a10] shadow-[0_0_15px_rgba(0,229,255,0.25)] group-hover:shadow-[0_0_25px_rgba(0,229,255,0.5)] transition-shadow duration-300"
          style={{ width: dimensions.img, height: dimensions.img }}
        >
          <img
            src="/logo.png"
            alt="NeuralFlix Logo"
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
          />
        </div>
      </div>

      {/* Brand Text */}
      {withText && (
        <div className="flex flex-col">
          <span
            className={`font-extrabold tracking-tight bg-gradient-to-r from-white via-cyan-200 to-purple-300 bg-clip-text text-transparent group-hover:from-accent-cyan group-hover:to-accent-purple transition-all duration-300 ${dimensions.text}`}
          >
            NeuralFlix
          </span>
        </div>
      )}
    </motion.div>
  );
}
