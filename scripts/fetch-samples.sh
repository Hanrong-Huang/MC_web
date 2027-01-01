#!/bin/bash
# download raw source samples (Salamander v3 FLAC; VSCO 2 CE and VCSL WAV, both
# CC0; field recordings from ESC-10) into <work>/raw/
# usage: bash scripts/fetch-samples.sh <work dir>   (then bake-audio.py, encode-samples.mjs)
S="${1:?usage: fetch-samples.sh <work dir>}"
mkdir -p "$S/raw/piano" "$S/raw/harp" "$S/raw/cello" "$S/raw/viola" "$S/raw/violin" "$S/raw/flute" "$S/raw/glock"
cd "$S/raw"
H=https://raw.githubusercontent.com
SAL=$H/sfzinstruments/SalamanderGrandPiano/master/Samples
for n in C1 F%231 C2 D%232 F%232 A2 C3 D%233 F%233 A3 C4 D%234 F%234 A4 C5 D%235 F%235 A5 C6 F%236 C7; do
  f=$(echo $n | sed 's/%23/s/'); curl -sSfL "$SAL/${n}v6.flac" -o "piano/$f.flac" &
done
curl -sSfL "$SAL/C4v10.flac" -o piano/C4_v10.flac &
curl -sSfL "$SAL/C4v3.flac" -o piano/C4_v3.flac &
wait
V=$H/sgossner/VSCO-2-CE/master
for n in E1_f G1_mp B1_mf D2_mf F2_mf A2_mf C3_mf E3_mf G3_mf B3_mf D4_mf F4_mf A4_mf C5_mf E5_mf G5_mf B5_mf D6_mf F6_mf A6_mf; do curl -sSfL "$V/Strings/Harp/KSHarp_$n.wav" -o "harp/$n.wav" & done; wait
for n in C1 E1 G1 B1 D2 F2 A2 C3 E3 G3 B3 D4 F4; do curl -sSfL "$V/Strings/Cello%20Section/susvib/susvib_${n}_v1_1.wav" -o "cello/$n.wav" & done; wait
for n in C2 D2 E2 G2 B2 D3 F3 A3 C4 E4 G4 B4 D5; do curl -sSfL "$V/Strings/Viola%20Section/susvib/ViolaEns_susvib_${n}_v1_1.wav" -o "viola/$n.wav" & done; wait
for n in G2 A2 B2 D3 F%233 A3 C4 E4 G4 B4 D5; do f=$(echo $n | sed 's/%23/s/'); curl -sSfL "$V/Strings/Violin%20Section/susVib/VlnEns_susVib_${n}_v1.wav" -o "violin/$f.wav" & done; wait
for n in C3 E3 A3 C4 E4 A4 C5 E5 A5 C6; do curl -sSfL "$V/Woodwinds/Flute/susvib/LDFlute_susvib_${n}_v1_1.wav" -o "flute/$n.wav" & done; wait
for n in G4 C5 G5 C6 G6 C7; do curl -sSfL "$V/Percussion/Glock/glock_medium_$n.wav" -o "glock/$n.wav" & done; wait

# ---- the orchestra and the odd corners (added for the richer score) ----
C=$H/sgossner/VCSL/master
# get <base url> <remote dir> <local dir> <remote name>=<local name>...
get() {
  local base="$1" dir="${2// /%20}" to="$3" n=0; shift 3; mkdir -p "$to"
  for p in "$@"; do
    [ -s "$to/${p#*=}.wav" ] || curl -sSfL "$base/${dir//#/%23}/$(echo "${p%%=*}" | sed 's/#/%23/g').wav" -o "$to/${p#*=}.wav" &
    n=$((n + 1)); [ $((n % 6)) = 0 ] && wait
  done
  wait
}
get $V "Brass/F Horn/sus" horn MOHorn_sus_G1_v3_1=43 MOHorn_sus_C1_v2_1=48 MOHorn_sus_F2_v3_1=53 MOHorn_sus_A2_v2_1=57 MOHorn_sus_C3_v2_1=60 MOHorn_sus_D4_v1_1=74
get $V "Strings/Solo Contrabass/SusVib" basses BKCtbss_SusVib_F#0_v1_rr1=30 BKCtbss_SusVib_A#0_v1_rr1=34 BKCtbss_SusVib_C1_v1_rr1=36 BKCtbss_SusVib_G#1_v1_rr1=44 BKCtbss_SusVib_C#2_v1_rr1=49
get $V "Strings/Cello Section/spic" spic spic_C1_v2_RR2=36 spic_G1_v2_RR2=43 spic_D2_v2_RR2=50 spic_A2_v2_RR2=57 spic_E3_v2_RR2=64 spic_G1_v2_RR1=43b spic_D2_v2_RR1=50b spic_A2_v2_RR1=57b
get $V "Strings/Cello Section/trem" trem trem_B1_v1_1=47 trem_F2_v1_1=53
get $V "Strings/Viola Section/trem" trem Violas_trem_B2_v1_rr1=59 Violas_trem_F3_v1_rr1=65
get $V "Strings/Violin Section/Trem" trem VlnEns_Trem_C4_v1=72 VlnEns_Trem_G4_v1=79
get $V "Strings/Cello Section/susvib" celli susvib_C1_v3_1=36 susvib_G1_v3_1=43 susvib_D2_v3_1=50 susvib_A2_v3_1=57 susvib_E3_v3_1=64
get $V "Percussion/Timpani" drums Timpani2_Hit_v4_rr1_Sum=timp1 Timpani3_Hit_v4_rr1_Sum=timp2 Timpani4_Hit_v4_rr1_Sum=timp3 Timpani3_Hit_v3_rr1_Sum=timps
get $V "Percussion/Timpani/Rolls" drums Timpani2_Roll_v3_rr1_Sum=roll
get $V "VSCO 1 Percussion/drums/other/ethnic/giant/mallet" drums EthnicLargeMallet_hit_mf_1=taiko1 EthnicLargeMallet_hit_f_1=taiko2 EthnicLargeMallet_hit_ff_2=taiko3
get "$C" "Membranophones/Struck Membranophones/Bass Drum 1" drums BDrumNew_hit_v3_rr1_Sum=bd1 BDrumNew_hit_v7_rr1_Sum=bd2
get "$C" "Membranophones/Struck Membranophones/Frame Drum" drums HDrumL_Hit_v2_rr2_Sum=frame1 HDrumL_Hit_v3_rr1_Sum=frame2 HDrumL_HitMuted_v2_rr1_Sum=frame3
get $V "VSCO 1 Percussion/varMetal/Gong" metal gong_hit_mf=gong
get "$C" "Idiophones/Struck Idiophones/Suspended Cymbal 1" metal susCymb1_cresc_4s=swell susCymb1_bow_7=bow1 susCymb1_bow_17=bow2
get "$C" "Idiophones/Struck Idiophones/Vibraphone/Bowed" glass Vibes_bowed_E3_rr1_Main=64 Vibes_bowed_D4_rr1_Main=74 Vibes_bowed_A4_rr1_Main=81
get "$C" "Idiophones/Struck Idiophones/Hand Chimes" bell sus_C3_r01_main=60 sus_G#3_r01_main=68 sus_E4_r01_main=76 sus_C5_r01_main=84 sus_G#5_r01_main=92
get "$C" "Idiophones/Struck Idiophones/Glockenspiel" celesta glock_soft_C5_02=84 glock_soft_G5_01=91 glock_soft_C6_01=96
get "$C" "Idiophones/Plucked Idiophones/Kalimba, Kenya" kalimba Mbira6_Normal_MainSpirit_F#3_k5_vl3_rr2=66 Mbira6_Normal_MainSpirit_B3_k3_vl3_rr2=71 Mbira6_Normal_MainSpirit_D#4_k13_vl3_rr2=75 Mbira6_Normal_MainSpirit_F#4_k14_vl3_rr2=78
get "$C" "Aerophones/Edge-blown Aerophones/Ocarina, Typical/Sustains/SusVib" ocarina StdOcarina_SusVib_A3=69 StdOcarina_SusVib_D#4=75 StdOcarina_SusVib_A4=81 StdOcarina_SusVib_C5=84
get "$C" "Chordophones/Zithers/Dan Tranh/Normal" zither B1_mf_1=47 F#2_mf_1=54 C#3_mf_1=61 G#3_mf_1=68 C#4_mf_1=73 F#4_mf_1=78 B4_mf_1=83
get $V "Woodwinds/Oboe/Vib" oboe Oboe_Vib_A#2_v1_Main=58 Oboe_Vib_F3_v1_Main=65 Oboe_Vib_A#3_v1_Main=70 Oboe_Vib_F4_v1_Main=77 Oboe_Vib_A#4_v1_Main=82
get $V "Woodwinds/Clarinet/susLong" clarinet DCClar_susLong_D2_v1_rr1_sum=50 DCClar_susLong_A#2_v1_rr1_sum=58 DCClar_susLong_F3_v1_rr1_sum=65 DCClar_susLong_A#3_v1_rr1_sum=70 DCClar_susLong_F4_v1_rr1_sum=77
get $V "Brass/Tenor Trombone/stac" brass tenortbn_stac_F1_v4_rr1=41 tenortbn_stac_A#1_v4_rr1=46 tenortbn_stac_F2_v4_rr1=53 tenortbn_stac_A#2_v4_rr1=58 tenortbn_stac_F3_v4_rr1=65
get "$C" "Idiophones/Struck Idiophones/Tubular Bells 1" chimes chimes_D3_ff_rr1=62 chimes_D4_ff_rr2=74
get "$C" "Idiophones/Struck Idiophones/Woodblock" clock wood_click3_vl2=wood1 wood_click_ff=wood2
get "$C" "Idiophones/Struck Idiophones/Anvil" clock Anvil_Hit3_v3_rr1_Mid=anvil
# field recordings: the ESC-10 clips whose own licence is CC0 (see CREDITS.md)
get $H "karolpiczak/ESC-50/master/audio" esc $(for n in 3-157149-A-10 5-198321-A-10 5-181766-A-10 2-117625-A-10 2-72970-A-10 4-182613-A-11 4-182613-B-11 5-208810-A-11 5-208810-B-11 2-125966-A-11 2-133863-A-11 4-204618-A-11 4-182368-A-12 3-158476-A-12 3-145774-A-12; do echo "$n=$n"; done)
du -sh *
