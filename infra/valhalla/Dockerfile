# Pinned upstream Valhalla image (linux/amd64); update only after route regression tests.
FROM ghcr.io/gis-ops/docker-valhalla/valhalla:latest@sha256:a853e024bbcaf0b53535be0d64065ab5350488419e9965255ab74d27db1c2f01

EXPOSE 8002

# The scripted upstream image builds the graph from tile_urls on first startup.
# UPK overrides the graph URL and build flags through the Durable Object environment.
