package main

import (
	"bytes"
	"errors"
	"fmt"
	"time"

	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/codecs"
	"github.com/bluenviron/mediacommon/v2/pkg/bits"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/h264"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/h265"
	mp4 "github.com/bluenviron/mediacommon/v2/pkg/formats/mp4/codecs"
)

func videoFormat(t *rtmp.Track) (mp4.Codec, string, error) {
	if t == nil {
		return nil, "", errors.New("missing video track")
	}
	switch v := t.Codec.(type) {
	case *codecs.H264:
		var sps h264.SPS
		if v == nil || sps.Unmarshal(v.SPS) != nil || len(v.PPS) < 2 || v.PPS[0]&0x1f != 8 {
			return nil, "", errors.New("invalid H.264 parameter sets")
		}
		// The first two unsigned Exp-Golomb fields identify the PPS and its parent SPS.
		pps := h264.EmulationPreventionRemove(v.PPS[1:])
		pos := 0
		id, err := bits.ReadGolombUnsigned(pps, &pos)
		if err != nil || id > 255 {
			return nil, "", errors.New("invalid H.264 PPS")
		}
		parent, err := bits.ReadGolombUnsigned(pps, &pos)
		if err != nil || parent != sps.ID {
			return nil, "", errors.New("H.264 PPS refers to a missing SPS")
		}
		return &mp4.H264{SPS: v.SPS, PPS: v.PPS}, fmt.Sprintf("avc1.%x", v.SPS[1:4]), nil

	case *codecs.H265:
		var sps h265.SPS
		var pps h265.PPS
		if v == nil || sps.Unmarshal(v.SPS) != nil || pps.Unmarshal(v.PPS) != nil || len(v.VPS) < 3 ||
			(v.VPS[0]>>1)&63 != 32 || v.VPS[2]>>4 != sps.VPSID || pps.SPSID != uint32(sps.ID) {
			return nil, "", errors.New("invalid H.265 parameter sets")
		}
		p := sps.ProfileTierLevel
		// RFC 6381 / ISO 14496-15 number compatibility flags from the low bit.
		var flags uint32
		for i, set := range p.GeneralProfileCompatibilityFlag {
			if set {
				flags |= 1 << i
			}
		}
		space := [4]string{"", "A", "B", "C"}[p.GeneralProfileSpace]
		tier := "LH"[p.GeneralTierFlag]
		codec := fmt.Sprintf("hvc1.%s%d.%X.%c%d", space, p.GeneralProfileIdc, flags, tier, p.GeneralLevelIdc)
		// Preserve all six constraint bytes, including profile-specific flags.
		// After the NAL header, SPS header and profile/compatibility occupy six bytes.
		rbsp := h264.EmulationPreventionRemove(v.SPS[2:])
		for _, b := range bytes.TrimRight(rbsp[6:12], "\x00") {
			codec += fmt.Sprintf(".%02X", b)
		}
		return &mp4.H265{VPS: v.VPS, SPS: v.SPS, PPS: v.PPS}, codec, nil
	default:
		return nil, "", errors.New("unsupported video codec")
	}
}

func videoPacket(hevc bool, pts, dts time.Duration, au [][]byte) (packet, bool) {
	// RTMP can carry parameter sets or SEI separately at the same DTS as
	// the picture. avc1/hvc1 store parameter sets in the initialization segment.
	var picture bool
	payload := make(h264.AVCC, 0, len(au))
	for _, nalu := range au {
		if len(nalu) == 0 || nalu[0]&0x80 != 0 {
			return packet{}, false
		}
		if hevc {
			if len(nalu) < 2 {
				return packet{}, false
			}
			kind := (nalu[0] >> 1) & 63
			if kind >= 32 && kind <= 34 {
				continue
			}
			picture = picture || kind <= 9 || (kind >= 16 && kind <= 21)
		} else {
			kind := nalu[0] & 31
			if kind == 7 || kind == 8 {
				continue
			}
			picture = picture || (kind >= 1 && kind <= 5)
		}
		payload = append(payload, nalu)
	}
	if !picture {
		return packet{}, false
	}
	key := h264.IsRandomAccess
	if hevc {
		key = h265.IsRandomAccess
	}
	data, err := payload.Marshal()
	if err != nil {
		return packet{}, false
	}
	return packet{video: true, key: key(payload), pts: pts, dts: dts, data: data}, true
}
