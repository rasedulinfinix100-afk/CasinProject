'use client';

import JackpotAWheel, { type JackpotSegment } from './JackpotAWheel';

const loadingSegments: JackpotSegment[] = [
  {index:0,prize_bdt:10000,probability_bps:95,min_bet_bdt:1,max_bet_bdt:10000},
  {index:1,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:2,prize_bdt:100,probability_bps:455,min_bet_bdt:1,max_bet_bdt:10000},
  {index:3,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:4,prize_bdt:9000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:5,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:6,prize_bdt:200,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:7,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:8,prize_bdt:8000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:9,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:10,prize_bdt:300,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:11,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:12,prize_bdt:7000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:13,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:14,prize_bdt:400,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:15,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:16,prize_bdt:6000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:17,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:18,prize_bdt:100,probability_bps:455,min_bet_bdt:1,max_bet_bdt:10000},
  {index:19,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:20,prize_bdt:5000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
];

export default function JackpotALoading() {
  return (
    <div className="jackpot-a-loading" role="status" aria-live="polite" aria-label="Loading Jackpot A game data">
      <div className="jackpot-a-loading-scene">
        <div className="jackpot-a-loading-wheel-frame">
          <JackpotAWheel
            segments={loadingSegments}
            rotation={0}
            spinning={false}
            durationMs={0}
            selectedSegments={[]}
            onToggleSegment={()=>{}}
            disabled={true}
            onTransitionEnd={()=>{}}
          />
          <div className="jackpot-a-loading-sweep" aria-hidden="true"/>
          <div className="jackpot-a-loading-sparks" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
        </div>
        <div className="jackpot-a-loading-energy" aria-hidden="true"><span/><span/></div>
      </div>
      <strong>JACKPOT A</strong>
      <span>Preparing your wheel · Loading game data securely</span>
      <div className="jackpot-a-loading-indicator" aria-hidden="true"><i/><i/><i/></div>
    </div>
  );
}