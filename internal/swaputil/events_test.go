package swaputil

import (
	"testing"
	"testing/synctest"

	"github.com/mostlygeek/llama-swap/internal/event"
)

func TestEvents_ResourceStateDoesNotCollideWithUpstream(t *testing.T) {
	resourceID := (ResourceStateChangeEvent{}).Type()
	for _, id := range []uint32{
		ProcessStateChangeEventID, ConfigFileChangedEventID, ActivityLogEventID,
		ModelPreloadedEventID, InFlightRequestsEventID, ProfileChangedEventID,
		ModelCapabilitiesChangedEventID, ProcessLoadingEventID, InferencePausedEventID,
		UpstreamDetectedEventID, PeerCatalogChangedEventID,
	} {
		if resourceID == id {
			t.Fatalf("resource state event collides with upstream event %#x", id)
		}
	}
}

func TestEvents_PeerCatalogAndResourceStateDelivery(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		dispatcher := event.NewDispatcher()
		defer dispatcher.Close()

		var peer PeerCatalogChangedEvent
		var resource ResourceStateChangeEvent
		event.Subscribe(dispatcher, func(e PeerCatalogChangedEvent) { peer = e })
		event.Subscribe(dispatcher, func(e ResourceStateChangeEvent) { resource = e })

		wantPeer := PeerCatalogChangedEvent{PeerID: "peer-a"}
		wantResource := ResourceStateChangeEvent{Model: "worker", Generation: 7}
		event.Publish(dispatcher, wantPeer)
		event.Publish(dispatcher, wantResource)
		synctest.Wait()
		if peer != wantPeer || resource != wantResource {
			t.Fatalf("received peer event %+v and resource event %+v", peer, resource)
		}
	})
}
