# Refrain / Cedar
Instrument card | Cedar | gap 5
The Cedar reader needs five slots between consecutive punches on the same pitch. Equal spacing of five passes. Include the join when the strip repeats. This is an invented workshop specification for a simulated reader.

# Refrain / Willow
Instrument card | Willow | gap 3
The Willow reader can repeat a pitch after three slots. A Cedar decision does not transfer to Willow. Both cards use the same pitch set and slot units. Neither describes a tested physical device.

# Refrain / Joint
Topology card | ring
In a loop the next occurrence after the last punch on a lane is the first one plus the strip length. A lone punch repeats once per lap. For a single pass leave out that final comparison. Measure every gap between holes even if one did not sound. In this simulation a short gap mutes only its destination pitch. Changing preview tempo has no effect on clearance.

# Refrain / Score
Score card | C4 D4 E4 F4 G4 A4 B4 C5
Use numbered slots starting at zero. One column holds a chord of distinct pitches at one slot. Preserve the pitches, the number of columns and the strict order of columns. An exclamation mark locks the entire column to its slot. Keep all moves within the strip and the user's integer shift limit.

# Refrain / Repair
Repair card | peak total earliest
First minimize the largest absolute shift of any column. Then minimize the sum of absolute shifts counted once per column. Break ties by choosing the lexicographically earliest slot vector. When no assignment works, give the constraints forcing a slot past its upper limit. Never discard a note or relax a lock silently.

# Refrain / Scope
Evidence card | require complete
Use one instrument card, the joint, score and repair cards, and these scope instructions. If the model is missing, ambiguous or unrecognized, abstain. Cite the rules separately from the computed schedule. A replayable query documents retrieval. It does not establish that the music is playable on real hardware.
