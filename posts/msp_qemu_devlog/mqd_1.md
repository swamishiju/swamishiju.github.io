---
Staging
Title: MSPM0 QEMU Devlog - 1
Date: Dec 16,2026
Tags: Embedded Development
Abstract:
Day 1 of working on emulating MSPM0L2228 on QEMU cuz I'm bored and eCTF QoL
---

# Day-1

I want to get the basic SoC up and running basic code today. I've implemented
the `cortex-m0plus` CPU based on a patch from [Gilles Grimaud](https://lore.kernel.org/qemu-devel/20261012165840.99050-2-gilles.grimaud@univ-lille.fr/)
the only main difference is adding the `M_UNPRIV` feature to `cortex-m0` I
don't know if I'll need more changes down the line but lite only. The MIDR I
got from OpenOCD/GDB on the launchpad 

```
(gdb) x/wx 0xE000ED00 # Address from m0p docs
0xe000ed00:     0x410cc601
```

```diff
--- a/target/arm/tcg/cpu-v7m.c
+++ b/target/arm/tcg/cpu-v7m.c
+static void cortex_m0plus_initfn(Object *obj)
+{
+    ARMCPU *cpu = ARM_CPU(obj);
+    ARMISARegisters *isar = &cpu->isar;
+    set_feature(&cpu->env, ARM_FEATURE_V6);
+    set_feature(&cpu->env, ARM_FEATURE_M);
+
+    /* M profile Unprivileged/Privileged Extension */
+    set_feature(&cpu->env, ARM_FEATURE_M_UNPRIV);
+
+    SET_IDREG(isar, MIDR, 0x410cc601);
+
+    /* Hopefully its the same */
+    SET_IDREG(isar, ID_PFR0, 0x00000030);
        ...
+    SET_IDREG(isar, ID_ISAR6, 0x00000000);
+}
@@ -324,6 +354,8 @@ static void arm_v7m_class_init(ObjectClass *oc, const void *data)
 static const ARMCPUInfo arm_v7m_cpus[] = {
+    { .name = "cortex-m0plus",   .initfn = cortex_m0plus_initfn,
+                             .class_init = arm_v7m_class_init },
```


This sorts the cpu, now I decided to put launchpad as a device (well nothing
about the launchpad is really important but we have to register a device so
might as well) and L2228 as the SoC.

```diff
--- a/hw/arm/Kconfig
+++ b/hw/arm/Kconfig
+config LP_MSPM0L2228
+    bool
+    default y
+    depends on TCG && ARM
+    select MSPM0L2228_SOC
+
+config MSPM0L2228_SOC
+    bool
+    default y
+    select ARM_V7M

--- a/hw/arm/meson.build
+++ b/hw/arm/meson.build
+arm_common_ss.add(when: 'CONFIG_MSPM0L2228_SOC', if_true: files('mspm0l2228_soc.c'))
+arm_common_ss.add(when: 'CONFIG_LP_MSPM0L2228', if_true: files('lp_mspm0l2228.c'))
```

The SoC and devices patches are a bit long, I'll link the full patch down. Recompiling qemu
with `-j16` is absolute peak, I put the following config options

```bash
../configure \
    --target-list=arm-softmmu \
    --enable-debug \
    --enable-debug-tcg \
    --enable-debug-info \
    --enable-trace-backends=log \
    --enable-plugins \
    --enable-tests

make -j16

# DTB support?    --enable-fdt=enabled \
```

This should now let us run code loaded as kernel (see `lp_mspm0l2228.c`)
```
armv7m_load_kernel(ARM_CPU(first_cpu),
                   machine->kernel_filename,
                   MSPM0L2228_FLASH_BASE, MSPM0L2228_FLASH_SIZE);
```

Now we should have the machine listed and we run basic code on it

```bash
d4pr0: test on master ❯ : ../qemu-system-arm -machine help | grep "msp"
lp_mspm0l2228        LP-MSPM0L2228 (Cortex-M0+)
d4pr0: test on master ❯ : ../qemu-system-arm -M lp_mspm0l2228 -kernel firmware.elf -nographic
QEMU 11.1.94 monitor - type 'help' for more information
```


## Some closing thoughts for the day

Building stuff out of source is annoying cuz `qemu-system-arm` and
`./qemu-system-arm` is not the same thing...beware of $PATH gaslighting.

Good debugging run

```bash
../qemu-system-arm -M lp_mspm0l2228     \
                   -kernel firmware.elf \
                   -nographic           \
                   -gdb tcp::1234       \
                   -d int,guest_errors
```

The QEMU Object Model is really interesting, worth a deep dive sometime later.

The Bee - Amorphis ... o7
