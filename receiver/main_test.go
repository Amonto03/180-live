package main

import (
	"encoding/json"
	"encoding/xml"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestPairing(t *testing.T) {
	r := receiver{ip: "192.168.1.10", host: "Studio.local", key: token()}
	request := func(origin string) string {
		req := httptest.NewRequest("GET", "http://"+local+"/pair", nil)
		req.Header.Set("Origin", origin)
		out := httptest.NewRecorder()
		r.desktop(out, req)
		if origin != studio {
			if out.Code != 403 {
				t.Fatal("unexpected origin permitted")
			}
			return ""
		}
		var reply map[string]string
		if json.Unmarshal(out.Body.Bytes(), &reply) != nil || reply["pair"] == "" {
			t.Fatal("no pair link")
		}
		return reply["pair"]
	}
	request("https://example.org")
	get := func(url string) *httptest.ResponseRecorder {
		out := httptest.NewRecorder()
		r.phone(out, httptest.NewRequest("GET", url, nil))
		return out
	}
	url := request(studio)
	if url != request(studio) {
		t.Fatal("premature rotation")
	}
	var config struct {
		URL string `xml:"service>servers>server>url"`
		Key string `xml:"service>key"`
	}
	if xml.Unmarshal(get(url+"/180-Live.xml").Body.Bytes(), &config) != nil || config.Key != r.key || config.URL != "rtmp://Studio.local:1935/live" {
		t.Fatal("invalid XML")
	}
	if !strings.Contains(get(url+"/180-IP.xml").Body.String(), r.ip) {
		t.Fatal("missing IP override")
	}
	r.expires = time.Now().Add(-time.Second)
	if get(url).Code != 404 || request(studio) == url {
		t.Fatal("expired link accepted")
	}
	r.ip = "192.168.1.11"
	if !strings.Contains(request(studio), r.ip) || !strings.Contains(get(request(studio)+"/180-Live.xml").Body.String(), "Studio.local") {
		t.Fatal("address did not refresh")
	}
}

func TestPhoneHDPreset(t *testing.T) {
	r := receiver{ip: "192.168.1.10", host: "Studio.local", key: token(), pair: token(), expires: time.Now().Add(time.Minute)}
	host := "http://" + r.ip + ":18181/"
	base := host + r.pair
	fetch := func(method, url string) *httptest.ResponseRecorder {
		out := httptest.NewRecorder()
		r.phone(out, httptest.NewRequest(method, url, nil))
		return out
	}
	page := fetch("GET", base).Body.String()
	if !strings.Contains(page, "0.0 Mb/s") || strings.Contains(page, "%!") {
		t.Fatal("invalid phone instructions")
	}
	for _, name := range []string{"180-Live.xml", "180-IP.xml", "180-Live-HD.xml", "180-HD-IP.xml"} {
		if !strings.Contains(page, `href="/`+r.pair+"/"+name+`"`) {
			t.Fatalf("missing %s link", name)
		}
	}
	for file, address := range map[string]string{"180-Live-HD.xml": r.host, "180-HD-IP.xml": r.ip} {
		path := "/" + file
		out := fetch("GET", base+path)
		h := out.Header()
		if out.Code != 200 || h.Get("Content-Type") != "application/xml" || h.Get("Cache-Control") != "no-store" ||
			h.Get("Content-Disposition") != `attachment; filename="`+file+`"` {
			t.Fatalf("invalid download headers for %s", file)
		}
		var xmlFile struct {
			XMLName xml.Name `xml:"streaming"`
			Name    string   `xml:"service>name"`
			Key     string   `xml:"service>key"`
			URL     string   `xml:"service>servers>server>url"`
			Config  []struct {
				Resolution string     `xml:"resolution,attr"`
				Extra      []xml.Attr `xml:",any,attr"`
				Bitrate    int        `xml:"bitrate"`
				Audio      int        `xml:"audio-bitrate"`
				Interval   int        `xml:"keyframe-interval"`
			} `xml:"service>profiles>profile>config"`
		}
		if xml.Unmarshal(out.Body.Bytes(), &xmlFile) != nil || xmlFile.Name != "180 Live HD" ||
			xmlFile.Key != r.key || xmlFile.URL != "rtmp://"+address+":1935/live" || len(xmlFile.Config) != 1 {
			t.Fatalf("invalid HD service in %s", file)
		}
		c := xmlFile.Config[0]
		if c.Resolution != "HD" || len(c.Extra) > 0 || c.Bitrate != 4000000 || c.Audio != 128000 || c.Interval != 2 {
			t.Fatalf("invalid HD config in %s", file)
		}
		for _, bad := range []*httptest.ResponseRecorder{
			fetch("POST", base+path), fetch("GET", host+"invalid"+path),
			fetch("GET", "http://example.org/"+r.pair+path), fetch("GET", base+path+".txt"),
		} {
			if bad.Code != 404 || strings.Contains(bad.Body.String(), r.key) {
				t.Fatal("unauthorized HD download")
			}
		}
	}
	r.expires = time.Now().Add(-time.Second)
	for _, path := range []string{"/180-Live-HD.xml", "/180-HD-IP.xml"} {
		if fetch("GET", base+path).Code != 404 {
			t.Fatal("expired HD preset link accepted")
		}
	}
}

func TestKey(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("HOME", dir)
	t.Setenv("XDG_CONFIG_HOME", dir)
	a, e := streamKey(false)
	b, f := streamKey(false)
	c, g := streamKey(true)
	if e != nil || f != nil || g != nil || len(a) != 32 || a != b || a == c {
		t.Fatal("key persistence or rotation failed")
	}
}
