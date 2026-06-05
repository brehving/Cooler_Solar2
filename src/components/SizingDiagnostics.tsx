/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useMemo } from 'react';
import { 
  ShieldCheck, 
  Info, 
  Sparkles, 
  Check, 
  AlertCircle, 
  Table, 
  Scaling, 
  Clock,
  Gauge, 
  Compass,
  AlertTriangle,
  FileCheck,
  TrendingDown,
  Activity
} from 'lucide-react';
import { CoolerModel, OperatingMode } from '../types';
import { 
  calculateMinIrradianceForFullSpeed, 
  getIrradianceForTime, 
  calculateOperatingState 
} from '../utils/solarCalculations';

interface SizingDiagnosticsProps {
  panelWattage: number;
  cooler: CoolerModel;
  irradiance: number;
  mpptEfficiency: number;
}

export function SizingDiagnostics({ 
  panelWattage, 
  cooler, 
  irradiance, 
  mpptEfficiency 
}: SizingDiagnosticsProps) {
  const peakPower = panelWattage;
  const load = cooler.wattage;
  
  // Power produced under current conditions
  const actualPowerProduced = Math.round(peakPower * (irradiance / 100) * mpptEfficiency * 10) / 10;
  const powerBalance = Math.round((actualPowerProduced - load) * 10) / 10;

  // Determination of Sizing adequacy at peak midday (100% irradiance)
  const peakUsablePower = peakPower * mpptEfficiency;
  const peakSizingRatio = peakUsablePower / load;

  let sizingStatus: 'under' | 'good' | 'generous' = 'good';
  let statusColor = '';
  let statusText = '';
  let adviceText = '';

  if (peakSizingRatio < 1.0) {
    sizingStatus = 'under';
    statusColor = 'bg-amber-50 border-amber-200 text-amber-900';
    statusText = 'Under-sized Solar Panel Arrangement';
    adviceText = `The current ${panelWattage}W panel is undersized for a ${load}W cooler. Even at peak midday sun output (100%), it only delivers up to ${Math.round(peakUsablePower)}W of usable power. The cooler cannot achieve full speed, and the system is prone to frequent shutdowns. Upgrade to at least a ${Math.round((load / mpptEfficiency) * 1.2)}W panel for standard operation.`;
  } else if (peakSizingRatio >= 1.0 && peakSizingRatio <= 1.4) {
    sizingStatus = 'good';
    statusColor = 'bg-emerald-50 border-emerald-200 text-emerald-900';
    statusText = 'Balanced Solar Sizing Match';
    adviceText = `Optimal setup! The ${panelWattage}W solar panel is a great fit for your ${load}W cooler load under peak sunshine, providing high fan RPMs. As light fades, the system transitions autonomously into Eco or Low mode to prevent pump motor stalling.`;
  } else {
    sizingStatus = 'generous';
    statusColor = 'bg-indigo-50 border-indigo-200 text-indigo-900';
    statusText = 'Generous Solar Headroom Offset';
    adviceText = `High shading buffer! The selected ${panelWattage}W panel features a ${Math.round((peakSizingRatio - 1) * 100)}% peak safety margin. This margin filters out cloud turbulence and allows the ventilation turbine to achieve full operational speeds at lower irradiance levels (down to ${Math.round(calculateMinIrradianceForFullSpeed(panelWattage, load, mpptEfficiency) as number)}% sun intensity).`;
  }

  // 1. Recommended Panel Sizes (theoretical vs 20% engineering buffer)
  const peakTheorMinPanel = Math.round(load / mpptEfficiency);
  const peakRecPanel = Math.round(peakTheorMinPanel * 1.2);

  const irrFraction = irradiance / 100;
  let currentTheorMinPanel = 'N/A';
  let currentRecPanel = 'N/A';
  if (irrFraction > 0.05) {
    const theorVal = Math.round(load / (irrFraction * mpptEfficiency));
    currentTheorMinPanel = `${theorVal}W`;
    currentRecPanel = `${Math.round(theorVal * 1.2)}W`;
  } else {
    currentTheorMinPanel = 'N/A (Irradiance too low)';
    currentRecPanel = 'N/A (Needs solar input)';
  }

  // 2. Panel Size vs Minimum Irradiance Required list
  const standardPanels = [50, 75, 100, 150, 200];
  const comparisonResults = standardPanels.map(size => {
    const minIrr = calculateMinIrradianceForFullSpeed(size, load, mpptEfficiency);
    return {
      size,
      threshold: minIrr === 'unreachable' ? 'Insufficient Capacity' : `${minIrr}% Sun`
    };
  });

  // 3. Daily Solar Modulation Profiler statistics
  // Evaluates hour profile from 6 AM to 6 PM (13 daylight hours)
  const dailyProfileStats = useMemo(() => {
    let fullHours = 0;
    let modulatedHours = 0;
    let shutdownHours = 0;

    for (let hr = 6; hr <= 18; hr++) {
      const irr = getIrradianceForTime(hr);
      const state = calculateOperatingState(panelWattage, irr, load, mpptEfficiency);
      if (state.mode === 'Full Speed') {
        fullHours++;
      } else if (state.mode === 'Shutdown') {
        shutdownHours++;
      } else {
        modulatedHours++;
      }
    }

    return {
      fullHours,
      modulatedHours,
      shutdownHours,
      totalActiveHours: fullHours + modulatedHours,
    };
  }, [panelWattage, load, mpptEfficiency]);

  // 4. Full-Speed Feasibility Status Definition (from three requested stages)
  const feasibilityStatus = useMemo(() => {
    if (actualPowerProduced >= load) {
      return {
        stage: '✅ Full Speed Possible' as const,
        color: 'bg-emerald-500/10 text-emerald-800 border-emerald-300',
        textColor: 'text-emerald-700',
        bullets: 'Full direct DC power match achieved. Fan and pump operating at 100% efficiency. Sizing headroom is completely stable.',
      };
    } else if (actualPowerProduced >= load * 0.25) {
      return {
        stage: '⚠ Reduced Speed Required' as const,
        color: 'bg-amber-500/10 text-amber-800 border-amber-300',
        textColor: 'text-amber-700',
        bullets: 'Insufficient weather power for peak. Micro-grid controller is modulating fan/pump output to protect elements from stalling.',
      };
    } else {
      return {
        stage: '❌ Insufficient Solar Power' as const,
        color: 'bg-rose-500/10 text-rose-800 border-rose-300',
        textColor: 'text-rose-700',
        bullets: 'Irradiance level drops below the 25% safety line. Evaporator pump and ventilation motor shut down to preserve circuits.',
      };
    }
  }, [actualPowerProduced, load]);

  // 5. Dial Gauge parameters for SVG Power Balance arc representation
  // Represents power balance ranging from -120W (full deficit) to +120W (full surplus)
  const gaugeNeedleRotation = useMemo(() => {
    const cappedBalance = Math.max(-120, Math.min(120, powerBalance));
    // Translate -120..120 range (240 span) to gauge angle of -90deg to +90deg (180 span)
    return (cappedBalance / 120) * 90;
  }, [powerBalance]);

  const pointerColor = powerBalance >= 0 ? '#10b981' : powerBalance >= -15 ? '#eab308' : '#ef4444';

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col space-y-6" id="diagnostics-card">
      
      {/* Title & Description */}
      <div>
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Compass className="w-5 h-5 text-emerald-600 animate-[spin_12s_linear_infinite]" />
          Systems Engineering Diagnostics
        </h3>
        <p className="text-xs text-slate-500">
          Professional sizing metrics, feasibility thresholds, and comparative solar modeling
        </p>
      </div>

      {/* PV Sizing Adequacy & Advice */}
      <section className={`border p-4 rounded-xl flex items-start gap-3 transition-colors ${statusColor}`}>
        {sizingStatus === 'under' ? (
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
        )}
        <div className="space-y-1">
          <span className="text-[10px] uppercase font-mono font-extrabold tracking-wider opacity-75">PV Micro-Grid Analysis</span>
          <h4 className="font-bold text-slate-950 text-xs">{statusText}</h4>
          <p className="text-[11px] leading-relaxed opacity-95">{adviceText}</p>
        </div>
      </section>

      {/* Recommended Sizing Specifications (Current vs Peak) */}
      <section className="bg-slate-50 border border-slate-150 rounded-xl p-4 space-y-3">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200/60 pb-2">
          <Scaling className="w-4 h-4 text-indigo-500" />
          Recommended Panel Sizing Summary
        </h4>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* Peak Sizing Column */}
          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">At Clear Day Peak (100% Irradiance):</span>
            <div className="mt-2 space-y-1 font-mono text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Theoretical Min:</span>
                <span className="font-bold text-slate-800">{peakTheorMinPanel}W</span>
              </div>
              <div className="flex justify-between border-t border-dashed border-slate-100 pt-1 font-bold">
                <span className="text-indigo-600">Recommended (+20%):</span>
                <span className="text-indigo-700">{peakRecPanel}W</span>
              </div>
            </div>
          </div>

          {/* Current Sizing Column */}
          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">At Current Sun ({irradiance}% Irradiance):</span>
            <div className="mt-2 space-y-1 font-mono text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Theoretical Min:</span>
                <span className="font-bold text-slate-800">{currentTheorMinPanel}</span>
              </div>
              <div className="flex justify-between border-t border-dashed border-slate-100 pt-1 font-bold">
                <span className="text-indigo-600">Recommended (+20%):</span>
                <span className="text-indigo-700">{currentRecPanel}</span>
              </div>
            </div>
          </div>

        </div>

        <p className="text-[10px] text-slate-400 leading-normal italic pt-1">
          Formula: Required Panel = Cooler Load / (Irradiance Fraction * MPPT Efficiency). Sizing includes standard 20% safety margin factor for ambient temperature coefficient losses and wiring voltage drops.
        </p>
      </section>

      {/* Grid: Feasibility Status + Power Balance SVG Dial Gauge */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        
        {/* Feasibility Status Dashboard */}
        <section className={`md:col-span-7 border rounded-xl p-4 flex flex-col justify-between ${feasibilityStatus.color}`} id="feasibility-status-dashboard">
          <div className="space-y-1">
            <span className="text-[9px] uppercase font-mono font-extrabold tracking-wider text-slate-500">Operation Feasibility Status</span>
            <h4 className={`text-sm font-black ${feasibilityStatus.textColor}`}>{feasibilityStatus.stage}</h4>
            <p className="text-[11px] leading-relaxed text-slate-700 pt-1">
              {feasibilityStatus.bullets}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200/40 mt-3 flex items-center justify-between text-[10px] font-mono font-bold text-slate-500">
            <span>Usable PV: {actualPowerProduced} W</span>
            <span>Rotor Load: {load} W</span>
          </div>
        </section>

        {/* Circular SVG Needle Power Gauge */}
        <section className="md:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col items-center justify-center text-white relative overflow-hidden" id="power-balance-gauge-box">
          <span className="text-[9px] uppercase font-mono font-bold text-slate-400 mb-1 z-10 self-center">Power Balance Meter</span>
          
          <div className="relative w-32 h-20 flex items-center justify-center mt-1">
            {/* SVG Arc Dial */}
            <svg className="w-full h-full" viewBox="0 0 100 50">
              {/* Deficit Area Arc (Red) */}
              <path d="M 10 50 A 40 40 0 0 1 50 10" fill="none" stroke="#ef4444" strokeWidth="6" opacity="0.8" />
              {/* Surplus Area Arc (Green) */}
              <path d="M 50 10 A 40 40 0 0 1 90 50" fill="none" stroke="#10b981" strokeWidth="6" opacity="0.8" />
              {/* 0 line */}
              <line x1="50" y1="10" x2="50" y2="15" stroke="#ffffff" strokeWidth="1.5" />
              
              {/* Indicator needle */}
              <line 
                x1="50" 
                y1="50" 
                x2="50" 
                y2="15" 
                stroke={pointerColor} 
                strokeWidth="2.5" 
                strokeLinecap="round"
                transform={`rotate(${gaugeNeedleRotation}, 50, 50)`}
                style={{ transformOrigin: '50px 50px', transition: 'transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)' }}
              />
              {/* Core dial center cap */}
              <circle cx="50" cy="50" r="5" fill="#334155" stroke="#ffffff" strokeWidth="1.5" />
            </svg>
            
            {/* Legend Bounds */}
            <span className="absolute bottom-0 left-0 text-[8px] font-mono text-slate-400 font-bold">-120W</span>
            <span className="absolute bottom-0 right-0 text-[8px] font-mono text-slate-400 font-bold">+120W</span>
            <span className="absolute top-1 left-1.5/2 text-[9px] font-mono text-slate-350 font-bold">0</span>
          </div>

          <div className="text-center mt-2 z-10">
            <span className={`text-sm font-black font-mono block ${powerBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {powerBalance >= 0 ? `+${powerBalance} W Surplus` : `${powerBalance} W Deficit`}
            </span>
            <span className="text-[9px] text-slate-450 font-mono block leading-none mt-1">Available vs. Load Delta</span>
          </div>
        </section>

      </div>

      {/* Engineering Insights & Daily Operating Profile */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-white space-y-3" id="engineering-insights-panel">
        <h4 className="text-xs font-black uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
          <FileCheck className="w-4 h-4 text-amber-505" />
          Engineering Sizing Insights Panel
        </h4>
        
        <ul className="space-y-2.5 text-slate-300 text-xs">
          <li className="flex items-start gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 flex-shrink-0" />
            <span>
              <strong>Expected Sun Exposure limits:</strong> Minimum solar intensity needed for the {cooler.name} is calculated to be <strong className="text-white font-mono">{calculateMinIrradianceForFullSpeed(panelWattage, load, mpptEfficiency) === 'unreachable' ? 'Unreachable at current panel size' : `${calculateMinIrradianceForFullSpeed(panelWattage, load, mpptEfficiency)}% irradiance`}</strong> to run on Full Speed.
            </span>
          </li>
          
          <li className="flex items-start gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 flex-shrink-0" />
            <span>
              <strong>Daily Solar Duty Profile:</strong> Based on standard sunrise-to-sunset trajectories: the ventilation turbine operates for <strong className="text-white font-mono">{dailyProfileStats.totalActiveHours} out of 13 daylight hours</strong>. Specifically, operating on <strong>Full Speed for {dailyProfileStats.fullHours} hours</strong>, modulating in <strong>conservation speed states for {dailyProfileStats.modulatedHours} hours</strong>, and in <strong>safety shutdown for {dailyProfileStats.shutdownHours} hours</strong>.
            </span>
          </li>

          <li className="flex items-start gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
            <span>
              <strong>Micro-Grid Load Feasibility:</strong> {powerBalance >= 0 ? `Direct power match: system is currently operating in equilibrium (at ${irradiance}% brightness), comfortably powering both the centrifugal turbine and submersible disperser.` : `The current irradiance output requires motor speed throttles to avoid stalling the water pump, running on a calculated fan reduction coefficient.`}
            </span>
          </li>
        </ul>
      </section>

      {/* Comparative Matrix Study */}
      <section className="bg-white border border-slate-150 rounded-xl p-4">
        <h4 className="text-xs font-bold text-slate-850 uppercase tracking-wider flex items-center gap-1.5 mb-2 border-b border-slate-100 pb-1.5">
          <Table className="w-4 h-4 text-emerald-500" />
          Comparative Array Threshold Matrix
        </h4>
        <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
          Operational sunrise threshold: shows the minimum sunshine brightness level needed for each standard panel size to sustain the {cooler.name} ({load}W) on peak Fan Speed.
        </p>

        <div className="overflow-x-auto rounded-lg border border-slate-100">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-205 text-slate-400 font-mono text-[9px] uppercase font-bold">
                <th className="py-2 px-3">Solar Panel (Watts)</th>
                <th className="py-2 px-3 text-right">Min Sun Irradiance Needed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparisonResults.map(result => {
                const isActive = result.size === panelWattage;
                const isUnder = result.threshold === 'Insufficient Capacity';
                return (
                  <tr 
                    key={result.size}
                    className={`transition-colors font-mono text-[11px] ${isActive ? 'bg-indigo-50/70 font-bold text-indigo-950 border-l-2 border-indigo-600' : 'hover:bg-slate-50/50'}`}
                  >
                    <td className="py-2.5 px-3 flex items-center gap-1.5 font-sans">
                      <div className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                      {result.size} W Array
                      {isActive && <span className="bg-indigo-150 text-indigo-805 text-[8px] px-1.5 rounded-full">Selected</span>}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-bold ${isUnder ? 'text-amber-600' : 'text-slate-800'}`}>
                      {result.threshold}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
