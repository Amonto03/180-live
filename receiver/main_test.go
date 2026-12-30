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
