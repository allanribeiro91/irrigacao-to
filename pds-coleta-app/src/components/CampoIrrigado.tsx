import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { cena } from '@/theme';

/**
 * Lavoura irrigada vista de cima: talhões, rio e pivôs centrais.
 * O braço do pivô maior gira devagar e acelera enquanto o app trabalha.
 */

const LARGURA = 393;
const ALTURA = 330;
const PRINCIPAL = { x: 286, y: 158, r: 104 };

const VOLTA_CALMA = 26000;
const VOLTA_RAPIDA = 2600;

type Pivo = { x: number; y: number; r: number; setores: [number, number, string][] };

const PIVOS: Pivo[] = [
  { x: 78, y: 92, r: 56, setores: [[20, 150, cena.verdeEscuro], [150, 235, cena.azulMedio]] },
  { x: 118, y: 236, r: 48, setores: [[-60, 70, cena.azulClaro], [70, 160, cena.verdeEscuro]] },
  { x: 8, y: 210, r: 52, setores: [[-40, 90, cena.azulMedio]] },
  { x: 402, y: 306, r: 62, setores: [[180, 290, cena.verdeEscuro]] },
  { x: 176, y: 12, r: 38, setores: [[40, 190, cena.azulClaro]] },
];

const TONS = [cena.fundo, cena.talhaoA, cena.talhaoB, cena.fundo, cena.talhaoC];

function ponto(cx: number, cy: number, r: number, graus: number) {
  const a = ((graus - 90) * Math.PI) / 180;
  return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
}

/** Fatia de círculo; 0° aponta para cima e cresce no sentido horário. */
function setor(cx: number, cy: number, r: number, de: number, ate: number) {
  return `M${cx} ${cy}L${ponto(cx, cy, r, de)}A${r} ${r} 0 ${ate - de > 180 ? 1 : 0} 1 ${ponto(cx, cy, r, ate)}Z`;
}

const Terreno = React.memo(function Terreno() {
  const talhoes = [];
  for (let l = 0; l < 8; l++) {
    for (let c = 0; c < 8; c++) {
      talhoes.push(
        <Rect
          key={`${l}-${c}`}
          x={-70 + c * 72 + (l % 2) * 22}
          y={-90 + l * 62}
          width={70}
          height={60}
          fill={TONS[(l * 3 + c * 2 + ((l * c) % 3)) % TONS.length]}
        />,
      );
    }
  }
  const { x, y, r } = PRINCIPAL;
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
      <Rect width={LARGURA} height={ALTURA} fill={cena.fundo} />
      <G transform="rotate(-13 196 165)">{talhoes}</G>

      <Path
        d="M-20 158C40 128 86 176 136 158S196 82 236 40S300 -8 330 -30"
        stroke={cena.margem}
        strokeWidth={22}
        fill="none"
      />
      <Path
        d="M-20 158C40 128 86 176 136 158S196 82 236 40S300 -8 330 -30"
        stroke={cena.rio}
        strokeWidth={9}
        fill="none"
      />

      {PIVOS.map((p) => (
        <G key={`${p.x}-${p.y}`}>
          <Circle cx={p.x} cy={p.y} r={p.r} fill={cena.pivo} />
          {p.setores.map(([de, ate, cor]) => (
            <Path key={de} d={setor(p.x, p.y, p.r, de, ate)} fill={cor} />
          ))}
          {[0.36, 0.68, 1].map((f) => (
            <Circle key={f} cx={p.x} cy={p.y} r={p.r * f} stroke={cena.trilha} strokeWidth={0.8} fill="none" />
          ))}
          <Circle cx={p.x} cy={p.y} r={1.8} fill={cena.braco} opacity={0.7} />
        </G>
      ))}

      <Circle cx={x} cy={y} r={r + 5} fill={cena.fundo} opacity={0.55} />
      <Circle cx={x} cy={y} r={r} fill={cena.pivoPrincipal} />
      <Path d={setor(x, y, r, 118, 208)} fill={cena.azulClaro} />
      <Path d={setor(x, y, r, 208, 262)} fill={cena.azulMedio} />
    </Svg>
  );
});

/**
 * Rastro irrigado atrás do braço: verde vivo que vai secando. As fatias saem
 * todas do braço e se somam, para não aparecer emenda entre elas.
 */
const FATIAS = 22;
const Braco = React.memo(function Braco() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 208 208">
      {Array.from({ length: FATIAS }, (_, i) => (
        <Path
          key={i}
          d={setor(104, 104, 104, -(i + 1) * 6, 0)}
          fill={cena.verde}
          opacity={0.11}
        />
      ))}
      <Line x1={104} y1={104} x2={104} y2={0} stroke={cena.braco} strokeWidth={2.2} />
      {[22, 43, 64, 85, 102].map((d) => (
        <Circle key={d} cx={104} cy={104 - d} r={2.6} fill={cena.braco} />
      ))}
    </Svg>
  );
});

const Trilhas = React.memo(function Trilhas() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 208 208">
      {[22, 43, 64, 85, 103.4].map((d) => (
        <Circle key={d} cx={104} cy={104} r={d} stroke={cena.trilha} strokeWidth={0.9} fill="none" />
      ))}
      <Circle cx={104} cy={104} r={6} fill={cena.braco} />
      <Circle cx={104} cy={104} r={2.6} fill={cena.fundo} />
    </Svg>
  );
});

export function CampoIrrigado({
  largura,
  altura,
  trabalhando = false,
}: {
  largura: number;
  altura: number;
  trabalhando?: boolean;
}) {
  const giro = useRef(new Animated.Value(0.13)).current;

  useEffect(() => {
    let vivo = true;
    const girar = (de: number) => {
      if (!vivo) return;
      const inicio = de % 1;
      giro.setValue(inicio);
      Animated.timing(giro, {
        toValue: inicio + 1,
        duration: trabalhando ? VOLTA_RAPIDA : VOLTA_CALMA,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => { if (finished) girar(inicio); });
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduzir) => {
        if (vivo && !reduzir) giro.stopAnimation(girar);
      });

    return () => {
      vivo = false;
      giro.stopAnimation();
    };
  }, [giro, trabalhando]);

  // Preenche a área toda sem distorcer, mantendo o pivô maior à direita.
  const k = Math.max(largura / LARGURA, altura / ALTURA);
  const { x, y, r } = PRINCIPAL;
  const caixa = { left: (x - r) * k, top: (y - r) * k, width: 2 * r * k, height: 2 * r * k };
  const rotate = giro.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: cena.fundo }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          position: 'absolute',
          right: 0,
          top: (altura - ALTURA * k) / 2,
          width: LARGURA * k,
          height: ALTURA * k,
        }}
      >
        <Terreno />
        <Animated.View style={[s.sobre, caixa, { transform: [{ rotate }] }]}>
          <Braco />
        </Animated.View>
        <View style={[s.sobre, caixa]}>
          <Trilhas />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({ sobre: { position: 'absolute' } });
