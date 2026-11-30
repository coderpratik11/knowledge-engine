## Learning objectives

By the end of this lesson, you should be able to explain positional notation, convert between decimal, binary, and hexadecimal, and use place values to reason about the representation of integers.

## Why number systems matter in computing

A computer stores and processes information using physical states that circuits can distinguish. At a digital logic boundary, those states are conventionally interpreted as two symbols: **0** and **1**. Binary is therefore a natural language for describing bit patterns, but it is not the only way engineers write or inspect them.

Decimal is convenient for everyday quantities. Binary exposes the individual bits. Hexadecimal provides a compact way to write binary patterns because one hexadecimal digit represents exactly four bits. All three are not different quantities; they are different notations for the same value.

## Positional notation

In a base-
\(b\) positional number system, each digit contributes its digit value multiplied by a power of the base. For digits \(d_n\ldots d_1d_0\):

\[
(d_nd_{n-1}\ldots d_0)_b = \sum_{i=0}^{n} d_i b^i
\]

The rightmost digit has weight \(b^0 = 1\). Moving one position to the left multiplies the weight by \(b\).

For decimal, the weights are powers of ten: ones, tens, hundreds, and so on. For binary, the weights are powers of two: 1, 2, 4, 8, 16, 32, and so on.

### Worked example: decimal 13 in binary

The binary place values needed to represent 13 are 8, 4, 2, and 1. We can select 8, then 4, then 1; we do not select 2.

| Place value | 8 | 4 | 2 | 1 |
|---|---:|---:|---:|---:|
| Selected? | 1 | 1 | 0 | 1 |

Therefore:

\[
13_{10}=1101_2=8+4+0+1
\]

Read the digits from left to right, but evaluate them using weights from right to left. The leftmost `1` above represents eight, not a “thousands” position. Binary positions are powers of two.

## Converting binary to decimal

Consider \(101101_2\):

\[
1(32)+0(16)+1(8)+1(4)+0(2)+1(1)=45
\]

So \(101101_2=45_{10}\).

A reliable method is to write the powers of two below the digits, then add only the weights whose digit is one.

## Converting decimal to binary

Repeated division by two gives the binary digits as remainders. Divide the number by two, record the remainder, and continue with the integer quotient until it reaches zero. Read the remainders from bottom to top.

For 13:

```text
13 ÷ 2 = 6 remainder 1
 6 ÷ 2 = 3 remainder 0
 3 ÷ 2 = 1 remainder 1
 1 ÷ 2 = 0 remainder 1

Read upward: 1101₂
```

An alternative for small values is to subtract the largest power of two that fits, then repeat with the remainder.

## Hexadecimal: a compact view of bits

Hexadecimal uses sixteen symbols: `0`–`9` and `A`–`F`, where `A` means ten and `F` means fifteen. Because \(16=2^4\), one hexadecimal digit maps exactly to four binary bits.

| Hex | Binary | Decimal |
|---|---|---:|
| 0 | 0000 | 0 |
| 5 | 0101 | 5 |
| A | 1010 | 10 |
| C | 1100 | 12 |
| F | 1111 | 15 |

Group a binary number into four-bit groups from the right. For example:

\[
1101\ 1010_2 = D\ A_{16} = DA_{16}
\]

The value is \(13\times16+10=218\) in decimal. This relationship is why hexadecimal is used for memory addresses, byte values, machine-code dumps, and network identifiers.

## Bits, bytes, and ranges

A **bit** is one binary digit. A **byte** is conventionally eight bits. An unsigned \(n\)-bit pattern can represent \(2^n\) distinct values, from zero through \(2^n-1\). Thus, an unsigned 8-bit value ranges from 0 to 255.

Be careful with the difference between a count of possible patterns and the largest represented value: eight bits have 256 possible patterns, but the largest unsigned value is 255 because counting begins at zero.

## Engineering connection

- A packet capture displays bytes, often in hexadecimal, because it is compact while preserving exact bit patterns.
- A memory address is commonly printed in hexadecimal because addresses are bit patterns and hex is easier to scan than long binary strings.
- Bit masks use binary structure to select, clear, or test individual flags.
- A network prefix such as `/24` describes how many leading bits of an IPv4 address identify the network. Subnetting builds directly on binary place value.

## Common mistakes

1. Treating binary positions as decimal tens or hundreds. Their weights are powers of two.
2. Reading `10` without a base. \(10_{10}\) is ten, while \(10_2\) is two.
3. Assuming one hexadecimal digit represents one byte. One hex digit represents four bits; two hex digits represent one byte.
4. Confusing 8 bits with a maximum value of 256. There are 256 patterns, but the unsigned range is 0–255.

## Knowledge check

Try these before looking up a solution:

1. Convert \(11001010_2\) to decimal. Show the place-value sum.
2. Convert \(173_{10}\) to binary using repeated division or powers of two.
3. Convert \(0x7B\) to binary and decimal.
4. How many distinct patterns can be represented by 12 bits? What is the largest unsigned value?
5. Explain why hexadecimal is convenient when inspecting a packet or memory dump.

## Practical investigation

On a Linux machine, inspect how common tools represent values:

```bash
printf '%d\n' 202
printf '%x\n' 202
printf '%b\n' 0b11001010
```

The shell's `printf` supports format conversions, but shell implementations vary in how they parse binary literals. For a predictable conversion experiment, Python is also useful:

```bash
python3 - <<'PY'
value = 202
print(f"decimal:     {value}")
print(f"binary:      {value:08b}")
print(f"hexadecimal: 0x{value:02X}")
PY
```

Record the output and explain why `11001010`, `CA`, and `202` can describe the same numerical value when the bases are specified correctly.

## Further reading

- *Computer Systems: A Programmer's Perspective*, chapter 2, for machine-level representation.
- *Computer Organization and Design*, introductory chapters on data representation.
- Python documentation: [Format Specification Mini-Language](https://docs.python.org/3/library/string.html#format-specification-mini-language).

## Mastery evidence

- **Level 1 — Explain:** Convert values and explain positional weights without notes.
- **Level 2 — Demonstrate:** Produce conversions using a script and verify them independently.
- **Level 3 — Diagnose:** Detect base, width, and overflow mistakes in a hex dump or bit mask.
- **Level 4 — Apply:** Reason about address fields, network prefixes, or binary protocol fields using the correct widths and bases.
