"""The Instagram trends job (P2, decision 46): slow, logged in with Nilay's own saved session, counts only.

This is the one place in the discovery service that reads Instagram with a login. Every other adapter
still refuses social hosts (`fetch.py`, `sites.py`). Nothing here imports Instaloader at module load:
the nightly pipeline runs without it (it is an optional dependency group, `trends`).
"""
