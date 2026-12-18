---
Staging
Title: MSPM0 QEMU Devlog - 2
Date: Dec 17,2026
Tags: Embedded Development
Abstract:
Day 2 of working on emulating MSPM0L2228 on QEMU cuz I'm bored and eCTF QoL
---

# Day-2

I got the TRNG peripheral up and running today, setting up register address
stuff was annoying so I gave the SVD, my HAL code and some basic addressing
stuff I handwrote wrote to an LLM and got decent code-gen. Cleaned that up a
bit and simplified implementation logic (the health tests are non-existant and
rng is always ready). I did make a field for `IMASK` and `RIS` but I think we
could've managed without it also. I could implement proper IRQ but that
headache is for future me. This the current state struct, the reset logic is a
bit scuffy but I think its fine.

```diff
--- /dev/null
+++ b/include/hw/misc/mspm0l2228_trng.h
@@ -0,0 +1,54 @@
+#ifndef HW_MISC_MSPM0L2228_TRNG_H
+#define HW_MISC_MSPM0L2228_TRNG_H
+
+
+#include "hw/core/sysbus.h"
+#include "qom/object.h"
+
+#define TYPE_MSPM0L2228_TRNG "mspm0l2228-trng" 
+OBJECT_DECLARE_SIMPLE_TYPE(MSPM0L2228TrngState, MSPM0L2228_TRNG)  
+
+#define TRNG_PWREN_KEY          0x26
+#define TRNG_RSTCTL_KEY         0xB1
+
+
+#define TRNG_PWREN            0x800
+#define TRNG_RSTCTL           0x804
+#define TRNG_GPRCM_STAT       0x814
....
+
+struct MSPM0L2228TrngState {
+    SysBusDevice parent_obj;
+    MemoryRegion mmio;
+    bool pwren;
+
+    uint32_t ctl;
+    uint32_t stat;
+    uint32_t test_results;
+
+    uint32_t ris;
+    uint32_t imask;
+};
+#endif
```

On another note I did some basic testing on the MPU and privilege levels using
the rust code which very happily worked out of the box. Testing dropping
privilege levels was easier and I am lazy, which works fine we need to see if
lifting using `svc` works.

```rust
#![no_std]
#![no_main]

use panic_halt as _;
use cortex_m_rt::entry;
use cortex_m::asm;
use cortex_m::register::control::{self, Npriv};
use mspm0l2228_hal::pac as _; // For IVT

#[entry]
fn main() -> ! {
    let mut x = 1u32;
    // Read CONTROL while still privileged.
    let ctrl = control::read();
    let initially_privileged = ctrl.npriv() == Npriv::Privileged;

    // Drop privilege.
    unsafe {
        let mut ctrl = ctrl;
        ctrl.set_npriv(Npriv::Unprivileged);
        control::write(ctrl);
        asm::isb();
    }

    // Verify by reading the CONTROL state captured before the transition.
    loop {
        if initially_privileged {
            x = x.wrapping_add(1);
        }
    }
}
```

The MPU code works with my test code unchanged and is verified to have the same
response on the board.

```rust
#![no_std]
#![no_main]

use panic_halt as _;
use cortex_m_rt::entry;
use cortex_m::{asm, register::control::{self, Npriv}};
use mspm0l2228_hal::pac as _;
use core::ptr;
use mspm0l2228_hal::mpu{self, mpu_config};

#[entry]
fn main() -> ! {
    let p1 = cortex_m::Peripherals::take().unwrap();
    let mut mpu_p = mpu::Mpu::new(p1.MPU);

    const FLASH_CODE_START: usize = 0x00000000;
    const FLASH_NONCODE_START: usize = 0x00020000;
    const RAM_START: usize = 0x20200000;
    const MMIO_START: usize = 0x40000000;
    const SCS_START: usize = 0xE0000000;

    const FLASH_CODE_REGION: mpu_config::Region = mpu_config::Region { // RX 128K };
    const FLASH_NONCODE_REGION: mpu_config::Region = mpu_config::Region { // - 128K };
    const RAM_REGION: mpu_config::Region = mpu_config::Region { // RW 32K };
    const MMIO_REGION: mpu_config::Region = mpu_config::Region { // RW 512M };
    const SCS_REGION: mpu_config::Region = mpu_config::Region { // RW 256M };

    let mut regions = mpu::ArrayVec::<mpu::mpu_config::Region, 8>::new();
    regions.push(FLASH_NONCODE_REGION);
    regions.push(FLASH_CODE_REGION);
    regions.push(RAM_REGION);
    regions.push(MMIO_REGION);
    regions.push(SCS_REGION);

    mpu_p.configure_unprivileged(&regions);

    unsafe {
        let mut ctrl = control::read();
        ctrl.set_npriv(Npriv::Unprivileged);
        control::write(ctrl);
        asm::isb();
    }

    let mut i = FLASH_NONCODE_START - 0x7;

    unsafe { loop {
        let _byte = ptr::read_volatile(i as *const u8);
        i+=1; // Will fault in 7 cycles
    } } 
}
```

## Some closing thoughts for the day

Being able to use GDB with QEMU is really nice, I do wish it had better rust
support but ig someday, or I should look into whether LLDB supports the same
protocols.

QOM is still amazing, its not as good as native OOP in languages but writing
code like this in C is amusing.

Arugula on pizza slaps and Alive - Audrey Mika.
