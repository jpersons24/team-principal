"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useThree, type CanvasProps } from "@react-three/fiber";
import {
  Bloom,
  EffectComposer,
  Noise,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, type ReactNode } from "react";

const isSmall = () => Math.min(window.screen.width, window.screen.height) < 700;

/** Some devices take the graphics card away when they run short. */
function LossWatch({ onLoss }: { onLoss?: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    if (!onLoss) return;
    canvas.addEventListener("webglcontextlost", onLoss);
    return () => canvas.removeEventListener("webglcontextlost", onLoss);
  }, [canvas, onLoss]);
  return null;
}

/** The setup all 3D scenes share: sharpness, glow, colors and a speed check. */
export function Stage({
  moving,
  onSlow,
  glow = 0.55,
  grain = 0.1,
  edges = 0.55,
  children,
  ...props
}: Omit<CanvasProps, "children"> & {
  /** False draws a new picture only when something changes. */
  moving: boolean;
  /** Called when the device cannot keep up, or stops drawing. */
  onSlow?: () => void;
  glow?: number;
  grain?: number;
  /** How dark the picture's corners are. */
  edges?: number;
  children: (small: boolean) => ReactNode;
}) {
  const small = isSmall();
  return (
    <Canvas
      // The box may still be growing into place, so its scale must not count.
      resize={{ offsetSize: true }}
      shadows="percentage"
      dpr={[1, small ? 1.5 : 2]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      frameloop={moving ? "always" : "demand"}
      {...props}
    >
      {moving && (
        <PerformanceMonitor
          ms={500}
          iterations={6}
          bounds={() => [24, 50]}
          flipflops={2}
          onDecline={onSlow}
        />
      )}
      <LossWatch onLoss={onSlow} />
      {children(small)}
      <EffectComposer multisampling={4}>
        <Bloom
          mipmapBlur
          intensity={glow}
          luminanceThreshold={1}
          luminanceSmoothing={0.3}
          radius={0.7}
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.25} darkness={edges} />
        <Noise premultiply opacity={grain} />
      </EffectComposer>
    </Canvas>
  );
}
