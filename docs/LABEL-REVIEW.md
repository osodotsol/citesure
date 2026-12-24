# Label review

Samuel, please check these 20 labels. They decide how we score the AI judge, so a wrong label makes the results wrong.

For each case, read the claim and the abstract text, then tick one box by changing `[ ]` to `[x]`. Judge only from the abstract shown, not from what you know about the paper. If you disagree, write the label you would give.

| Label | Use it when |
| --- | --- |
| `supported` | The abstract backs every part of the claim. |
| `partially_supported` | The abstract backs one part and does not address another part. |
| `not_confirmed` | The abstract does not address the claim. The full paper might. |
| `contradicted` | A sentence in the abstract says the opposite. |

Cases labelled `partially_supported` or `not_confirmed` show the whole abstract, because you need all of it to see that something is missing. The others show the sentence that decides the label.

Please finish before running `npm run bench:judge`, so the results can't influence your answers. The benchmark reads your ticks from this file and reports the cases you agreed with separately from the rest. Leave `bench/corpus/support/cases.json` as it is; disagreements are listed in the results, not hidden.

## sup-dev-01

**Claim:** LoRA adapts a pre-trained model by keeping its original weights frozen and training low-rank matrices added to each layer.

**Paper:** [LoRA: Low-Rank Adaptation of Large Language Models](https://openalex.org/W3168867926)

**From the abstract:**

> We propose Low-Rank Adaptation, or LoRA, which freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Transformer architecture, greatly reducing the number of trainable parameters for downstream tasks.

**Label:** `supported`. The abstract says LoRA freezes the pre-trained weights and injects trainable rank decomposition matrices into each layer.

- [x] Agree
- [ ] Disagree. Correct label:

## sup-dev-03

**Claim:** In federated learning, parameter-efficient methods fall further behind full fine-tuning as users' data becomes more varied.

**Paper:** [SLoRA: Federated Parameter Efficient Fine-Tuning of Language Models](https://openalex.org/W4385848613)

**From the abstract:**

> Specifically, our investigation reveals that as the data across users becomes more diverse, the gap between fully fine-tuning the model and employing PEFT methods widens.

**Label:** `supported`. The abstract says the gap between full fine-tuning and PEFT widens as data across users becomes more diverse.

- [ ] Agree
- [x] Disagree. Correct label: `partially_supported` — "the abstract supports that the gap widens with greater data diversity, but does not state that PEFT is the method falling behind."

## sup-dev-04

**Claim:** LoRA limits forgetting more than standard regularisation methods such as weight decay and dropout do.

**Paper:** [LoRA Learns Less and Forgets Less](https://openalex.org/W4397028161)

**From the abstract:**

> We show that LoRA mitigates forgetting more than common regularization techniques such as weight decay and dropout; it also helps maintain more diverse generations.

**Label:** `supported`. The abstract states this comparison directly.

- [x] Agree
- [ ] Disagree. Correct label:

## par-dev-01

**Claim:** For GPT-3 175B, LoRA cuts the number of trainable parameters by 10,000 times and halves the electricity used in training.

**Paper:** [LoRA: Low-Rank Adaptation of Large Language Models](https://openalex.org/W3168867926)

**Whole abstract:**

> An important paradigm of natural language processing consists of large-scale pre-training on general domain data and adaptation to particular tasks or domains. As we pre-train larger models, full fine-tuning, which retrains all model parameters, becomes less feasible. Using GPT-3 175B as an example -- deploying independent instances of fine-tuned models, each with 175B parameters, is prohibitively expensive. We propose Low-Rank Adaptation, or LoRA, which freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Transformer architecture, greatly reducing the number of trainable parameters for downstream tasks. Compared to GPT-3 175B fine-tuned with Adam, LoRA can reduce the number of trainable parameters by 10,000 times and the GPU memory requirement by 3 times. LoRA performs on-par or better than fine-tuning in model quality on RoBERTa, DeBERTa, GPT-2, and GPT-3, despite having fewer trainable parameters, a higher training throughput, and, unlike adapters, no additional inference latency. We also provide an empirical investigation into rank-deficiency in language model adaptation, which sheds light on the efficacy of LoRA. We release a package that facilitates the integration of LoRA with PyTorch models and provide our implementations and model checkpoints for RoBERTa, DeBERTa, and GPT-2 at https://github.com/microsoft/LoRA.

**Label:** `partially_supported`. The 10,000 times reduction is stated. Electricity use is not mentioned.

- [x] Agree
- [ ] Disagree. Correct label:

## par-dev-02

**Claim:** Kronecker-based modules can outperform state-of-the-art parameter-efficient methods on the GLUE benchmark and on machine translation.

**Paper:** [KronA: Parameter Efficient Tuning with Kronecker Adapter](https://arxiv.org/abs/2212.10650)

**Whole abstract:**

> Fine-tuning a Pre-trained Language Model (PLM) on a specific downstream task has been a well-known paradigm in Natural Language Processing. However, with the ever-growing size of PLMs, training the entire model on several downstream tasks becomes very expensive and resource-hungry. Recently, different Parameter Efficient Tuning (PET) techniques are proposed to improve the efficiency of fine-tuning PLMs. One popular category of PET methods is the low-rank adaptation methods which insert learnable truncated SVD modules into the original model either sequentially or in parallel. However, low-rank decomposition suffers from limited representation power. In this work, we address this problem using the Kronecker product instead of the low-rank representation. We introduce KronA, a Kronecker product-based adapter module for efficient fine-tuning of Transformer-based PLMs. We apply the proposed methods for fine-tuning T5 on the GLUE benchmark to show that incorporating the Kronecker-based modules can outperform state-of-the-art PET methods.

**Label:** `partially_supported`. The GLUE result is stated. Machine translation is not mentioned.

- [x] Agree
- [ ] Disagree. Correct label:

## par-dev-04

**Claim:** In standard low-rank settings LoRA performs worse than full finetuning, but this gap disappears in models above 70 billion parameters.

**Paper:** [LoRA Learns Less and Forgets Less](https://openalex.org/W4397028161)

**Whole abstract:**

> Low-Rank Adaptation (LoRA) is a widely-used parameter-efficient finetuning method for large language models. LoRA saves memory by training only low rank perturbations to selected weight matrices. In this work, we compare the performance of LoRA and full finetuning on two target domains, programming and mathematics. We consider both the instruction finetuning (approximately 100K prompt-response pairs) and continued pretraining (20B unstructured tokens) data regimes. Our results show that, in the standard low-rank settings, LoRA substantially underperforms full finetuning. Nevertheless, LoRA better maintains the base model's performance on tasks outside the target domain. We show that LoRA mitigates forgetting more than common regularization techniques such as weight decay and dropout; it also helps maintain more diverse generations. Finally, we show that full finetuning learns perturbations with a rank that is 10-100X greater than typical LoRA configurations, possibly explaining some of the reported gaps. We conclude by proposing best practices for finetuning with LoRA.

**Label:** `partially_supported`. The underperformance is stated. The effect of model size is not mentioned.

- [x] Agree
- [ ] Disagree. Correct label:

## not-dev-03

**Claim:** KronA uses less GPU memory during training than LoRA.

**Paper:** [KronA: Parameter Efficient Tuning with Kronecker Adapter](https://arxiv.org/abs/2212.10650)

**Whole abstract:**

> Fine-tuning a Pre-trained Language Model (PLM) on a specific downstream task has been a well-known paradigm in Natural Language Processing. However, with the ever-growing size of PLMs, training the entire model on several downstream tasks becomes very expensive and resource-hungry. Recently, different Parameter Efficient Tuning (PET) techniques are proposed to improve the efficiency of fine-tuning PLMs. One popular category of PET methods is the low-rank adaptation methods which insert learnable truncated SVD modules into the original model either sequentially or in parallel. However, low-rank decomposition suffers from limited representation power. In this work, we address this problem using the Kronecker product instead of the low-rank representation. We introduce KronA, a Kronecker product-based adapter module for efficient fine-tuning of Transformer-based PLMs. We apply the proposed methods for fine-tuning T5 on the GLUE benchmark to show that incorporating the Kronecker-based modules can outperform state-of-the-art PET methods.

**Label:** `not_confirmed`. Near miss: the abstract says low-rank methods have limited representation power and compares task results, not memory.

- [x] Agree
- [ ] Disagree. Correct label:

## not-dev-04

**Claim:** FeDeRA protects users from having their training data reconstructed by an attacker.

**Paper:** [FeDeRA:Efficient Fine-tuning of Language Models in Federated Learning Leveraging Weight Decomposition](https://openalex.org/W4396821290)

**Whole abstract:**

> Despite their exceptional performance on various tasks after fine-tuning, pre-trained language models (PLMs) face significant challenges due to growing privacy concerns with data in centralized training methods. We consider federated learning (FL) to fine-tune PLMs in this paper. However, the substantial number of parameters in PLMs poses significant difficulties for client devices with limited communication and computational resources. One promising solution is to exploit parameter-efficient fine-tuning (PEFT) into FL, which trains a much smaller set of parameters than full parameter fine-tuning (FFT). Although remarkably improving training efficiency, PEFT methods may lead to degraded performance especially when data across different clients are non i.i.d, as revealed by experimental results. To overcome this, we propose FeDeRA, which extends and improves a widely used PEFT method, i.e., low-rank adaption (LoRA). FeDeRA follows LoRA by decomposing the weight matrices of the PLMs into low-rank matrices, which allows for more efficient computation and parameter updates during fine-tuning. Different from LoRA which simply initializes these low-rank matrices by random sampling or zeros, the proposed FeDeRA initializes these matrices by the results of performing singular value decomposition (SVD) on the pre-trained weight matrices. Extensive experiments across various tasks and datasets show that FeDeRA outperforms the considered PEFT baselines and is comparable to or even surpasses FFT method within the FL setting in terms of task performance. Moreover, FeDeRA requires only 1% trainable paramentes compared to FFT, significantly reducing training time costs by more than 90% to achieve the same task performance level. The experimental results also highlight the robustness of FeDeRA against data heterogeneity, as it maintains stable task performance even as data heterogeneity increases.

**Label:** `not_confirmed`. Near miss: privacy concerns motivate the work, but the abstract claims no protection against such attacks.

- [x] Agree
- [ ] Disagree. Correct label:

## con-dev-01

**Claim:** Like adapters, LoRA slows a model down at inference time.

**Paper:** [LoRA: Low-Rank Adaptation of Large Language Models](https://openalex.org/W3168867926)

**From the abstract:**

> LoRA performs on-par or better than fine-tuning in model quality on RoBERTa, DeBERTa, GPT-2, and GPT-3, despite having fewer trainable parameters, a higher training throughput, and, unlike adapters, no additional inference latency.

**Label:** `contradicted`. Reverses the statement that LoRA has, unlike adapters, no additional inference latency.

- [x] Agree
- [ ] Disagree. Correct label:

## con-dev-02

**Claim:** In standard low-rank settings, LoRA clearly outperforms full finetuning on programming and mathematics.

**Paper:** [LoRA Learns Less and Forgets Less](https://openalex.org/W4397028161)

**From the abstract:**

> Our results show that, in the standard low-rank settings, LoRA substantially underperforms full finetuning.

**Label:** `contradicted`. Reverses the statement that LoRA substantially underperforms full finetuning in those settings.

- [x] Agree
- [ ] Disagree. Correct label:

## sup-test-02

**Claim:** AnimateDiff's motion module is trained once and can then be added to any personalised model built on the same base model.

**Paper:** [AnimateDiff: Animate Your Personalized Text-to-Image Diffusion Models without Specific Tuning](https://openalex.org/W4383994075)

**From the abstract:**

> At the core of our framework is a plug-and-play motion module that can be trained once and seamlessly integrated into any personalized T2Is originating from the same base T2I.
>
> Once trained, the motion module can be inserted into a personalized T2I model to form a personalized animation generator.

**Label:** `supported`. The abstract says the module is trained once and integrates into any personalized T2I from the same base T2I.

- [x] Agree
- [ ] Disagree. Correct label:

## sup-test-04

**Claim:** FedPara performs about as well as the model with its original layers while cutting communication costs by 3 to 10 times.

**Paper:** [FedPara: Low-Rank Hadamard Product for Communication-Efficient Federated Learning](https://openalex.org/W3209119160)

**From the abstract:**

> This property enables to achieve comparable performance while requiring 3 to 10 times lower communication costs than the model with the original layers, which is not achievable by the traditional low-rank methods.

**Label:** `supported`. The abstract states comparable performance with 3 to 10 times lower communication costs.

- [x] Agree
- [ ] Disagree. Correct label:

## sup-test-05

**Claim:** Generating high-quality video depends on carefully curated pretraining data.

**Paper:** [Stable Video Diffusion: Scaling Latent Video Diffusion Models to Large Datasets](https://openalex.org/W4389115686)

**From the abstract:**

> Furthermore, we demonstrate the necessity of a well-curated pretraining dataset for generating high-quality videos and present a systematic curation process to train a strong base model, including captioning and filtering strategies.

**Label:** `supported`. The abstract says it demonstrates the necessity of a well-curated pretraining dataset.

- [x] Agree
- [ ] Disagree. Correct label:

## par-test-01

**Claim:** LoRA-based tuning costs less to train than full-parameter fine-tuning and gives more accurate answers in Chinese.

**Paper:** [A Comparative Study between Full-Parameter and LoRA-based Fine-Tuning on Chinese Instruction Data for Instruction Following Large Language Model](https://openalex.org/W4366456545)

**Whole abstract:**

> Recently, the instruction-tuning of large language models is a crucial area of research in the field of natural language processing. Due to resource and cost limitations, several researchers have employed parameter-efficient tuning techniques, such as LoRA, for instruction tuning, and have obtained encouraging results In comparison to full-parameter fine-tuning, LoRA-based tuning demonstrates salient benefits in terms of training costs. In this study, we undertook experimental comparisons between full-parameter fine-tuning and LoRA-based tuning methods, utilizing LLaMA as the base model. The experimental results show that the selection of the foundational model, training dataset scale, learnable parameter quantity, and model training cost are all important factors. We hope that the experimental conclusions of this paper can provide inspiration for training large language models, especially in the field of Chinese, and help researchers find a better trade-off strategy between training cost and model performance. To facilitate the reproduction of the paper's results, the dataset, model and code will be released.

**Label:** `partially_supported`. The training cost benefit is stated. The abstract does not say which method answers more accurately.

- [x] Agree
- [ ] Disagree. Correct label:

## par-test-03

**Claim:** LoRAX can serve several LoRA fine-tuned models on one GPU and doubles the throughput of other inference servers.

**Paper:** [LoRA Land: 310 Fine-tuned LLMs that Rival GPT-4, A Technical Report](https://openalex.org/W4396821554)

**Whole abstract:**

> Low Rank Adaptation (LoRA) has emerged as one of the most widely adopted methods for Parameter Efficient Fine-Tuning (PEFT) of Large Language Models (LLMs). LoRA reduces the number of trainable parameters and memory usage while achieving comparable performance to full fine-tuning. We aim to assess the viability of training and serving LLMs fine-tuned with LoRA in real-world applications. First, we measure the quality of LLMs fine-tuned with quantized low rank adapters across 10 base models and 31 tasks for a total of 310 models. We find that 4-bit LoRA fine-tuned models outperform base models by 34 points and GPT-4 by 10 points on average. Second, we investigate the most effective base models for fine-tuning and assess the correlative and predictive capacities of task complexity heuristics in forecasting the outcomes of fine-tuning. Finally, we evaluate the latency and concurrency capabilities of LoRAX, an open-source Multi-LoRA inference server that facilitates the deployment of multiple LoRA fine-tuned models on a single GPU using shared base model weights and dynamic adapter loading. LoRAX powers LoRA Land, a web application that hosts 25 LoRA fine-tuned Mistral-7B LLMs on a single NVIDIA A100 GPU with 80GB memory. LoRA Land highlights the quality and cost-effectiveness of employing multiple specialized LLMs over a single, general-purpose LLM.

**Label:** `partially_supported`. Serving multiple models on a single GPU is stated. No comparison with other servers is given.

- [x] Agree
- [ ] Disagree. Correct label:

## not-test-01

**Claim:** AnimateDiff produces longer clips than earlier text-to-video systems.

**Paper:** [AnimateDiff: Animate Your Personalized Text-to-Image Diffusion Models without Specific Tuning](https://openalex.org/W4383994075)

**Whole abstract:**

> With the advance of text-to-image (T2I) diffusion models (e.g., Stable Diffusion) and corresponding personalization techniques such as DreamBooth and LoRA, everyone can manifest their imagination into high-quality images at an affordable cost. However, adding motion dynamics to existing high-quality personalized T2Is and enabling them to generate animations remains an open challenge. In this paper, we present AnimateDiff, a practical framework for animating personalized T2I models without requiring model-specific tuning. At the core of our framework is a plug-and-play motion module that can be trained once and seamlessly integrated into any personalized T2Is originating from the same base T2I. Through our proposed training strategy, the motion module effectively learns transferable motion priors from real-world videos. Once trained, the motion module can be inserted into a personalized T2I model to form a personalized animation generator. We further propose MotionLoRA, a lightweight fine-tuning technique for AnimateDiff that enables a pre-trained motion module to adapt to new motion patterns, such as different shot types, at a low training and data collection cost. We evaluate AnimateDiff and MotionLoRA on several public representative personalized T2I models collected from the community. The results demonstrate that our approaches help these models generate temporally smooth animation clips while preserving the visual quality and motion diversity. Codes and pre-trained weights are available at https://github.com/guoyww/AnimateDiff.

**Label:** `not_confirmed`. Near miss: the abstract reports smoothness, quality and diversity, not clip length.

- [x] Agree
- [ ] Disagree. Correct label:

## not-test-02

**Claim:** Stable Video Diffusion was trained only on videos whose owners had given permission.

**Paper:** [Stable Video Diffusion: Scaling Latent Video Diffusion Models to Large Datasets](https://openalex.org/W4389115686)

**Whole abstract:**

> We present Stable Video Diffusion - a latent video diffusion model for high-resolution, state-of-the-art text-to-video and image-to-video generation. Recently, latent diffusion models trained for 2D image synthesis have been turned into generative video models by inserting temporal layers and finetuning them on small, high-quality video datasets. However, training methods in the literature vary widely, and the field has yet to agree on a unified strategy for curating video data. In this paper, we identify and evaluate three different stages for successful training of video LDMs: text-to-image pretraining, video pretraining, and high-quality video finetuning. Furthermore, we demonstrate the necessity of a well-curated pretraining dataset for generating high-quality videos and present a systematic curation process to train a strong base model, including captioning and filtering strategies. We then explore the impact of finetuning our base model on high-quality data and train a text-to-video model that is competitive with closed-source video generation. We also show that our base model provides a powerful motion representation for downstream tasks such as image-to-video generation and adaptability to camera motion-specific LoRA modules. Finally, we demonstrate that our model provides a strong multi-view 3D-prior and can serve as a base to finetune a multi-view diffusion model that jointly generates multiple views of objects in a feedforward fashion, outperforming image-based methods at a fraction of their compute budget. We release code and model weights at https://github.com/Stability-AI/generative-models .

**Label:** `not_confirmed`. Near miss: the abstract discusses data curation, not permission.

- [x] Agree
- [ ] Disagree. Correct label:

## not-test-04

**Claim:** mPLUG-Owl describes objects that are not in the image less often than other models do.

**Paper:** [mPLUG-Owl: Modularization Empowers Large Language Models with Multimodality](https://openalex.org/W4367367040)

**Whole abstract:**

> Large language models (LLMs) have demonstrated impressive zero-shot abilities on a variety of open-ended tasks, while recent research has also explored the use of LLMs for multi-modal generation. In this study, we introduce mPLUG-Owl, a novel training paradigm that equips LLMs with multi-modal abilities through modularized learning of foundation LLM, a visual knowledge module, and a visual abstractor module. This approach can support multiple modalities and facilitate diverse unimodal and multimodal abilities through modality collaboration. The training paradigm of mPLUG-Owl involves a two-stage method for aligning image and text, which learns visual knowledge with the assistance of LLM while maintaining and even improving the generation abilities of LLM. In the first stage, the visual knowledge module and abstractor module are trained with a frozen LLM module to align the image and text. In the second stage, language-only and multi-modal supervised datasets are used to jointly fine-tune a low-rank adaption (LoRA) module on LLM and the abstractor module by freezing the visual knowledge module. We carefully build a visually-related instruction evaluation set OwlEval. Experimental results show that our model outperforms existing multi-modal models, demonstrating mPLUG-Owl's impressive instruction and visual understanding ability, multi-turn conversation ability, and knowledge reasoning ability. Besides, we observe some unexpected and exciting abilities such as multi-image correlation and scene text understanding, which makes it possible to leverage it for harder real scenarios, such as vision-only document comprehension. Our code, pre-trained model, instruction-tuned models, and evaluation set are available at https://github.com/X-PLUG/mPLUG-Owl. The online demo is available at https://www.modelscope.cn/studios/damo/mPLUG-Owl.

**Label:** `not_confirmed`. Near miss: overall performance is reported, but the abstract does not mention this kind of error.

- [x] Agree
- [ ] Disagree. Correct label:

## con-test-01

**Claim:** AnimateDiff has to be tuned separately for each personalised model it animates.

**Paper:** [AnimateDiff: Animate Your Personalized Text-to-Image Diffusion Models without Specific Tuning](https://openalex.org/W4383994075)

**From the abstract:**

> In this paper, we present AnimateDiff, a practical framework for animating personalized T2I models without requiring model-specific tuning.

**Label:** `contradicted`. Reverses the statement that it works without requiring model-specific tuning.

- [x] Agree
- [ ] Disagree. Correct label:

## con-test-03

**Claim:** For generating several views of an object, the finetuned video model performs worse than image-based methods.

**Paper:** [Stable Video Diffusion: Scaling Latent Video Diffusion Models to Large Datasets](https://openalex.org/W4389115686)

**From the abstract:**

> Finally, we demonstrate that our model provides a strong multi-view 3D-prior and can serve as a base to finetune a multi-view diffusion model that jointly generates multiple views of objects in a feedforward fashion, outperforming image-based methods at a fraction of their compute budget.

**Label:** `contradicted`. Reverses the statement that the multi-view model outperforms image-based methods.

- [x] Agree
- [ ] Disagree. Correct label:

## AI second review (Claude, planning chat, 24 Dec 2026)

All 20 labels agreed, as reported by Samuel from the planning chat. The short reasons below were written afterwards by Claude Code from the abstracts. This review ticks no boxes and is not counted in the benchmark's author-agreed results.

| Case | Result | Reason |
| --- | --- | --- |
| sup-dev-01 | Agreed | Freezing and trainable matrices stated |
| sup-dev-03 | Agreed | Gap widens as diversity grows |
| sup-dev-04 | Agreed | Direct comparison with both techniques |
| par-dev-01 | Agreed | Parameter cut stated; electricity absent |
| par-dev-02 | Agreed | GLUE stated; machine translation absent |
| par-dev-04 | Agreed | Underperformance stated; model-size effect absent |
| not-dev-03 | Agreed | Memory use is never compared |
| not-dev-04 | Agreed | No attack protection is claimed |
| con-dev-01 | Agreed | Abstract: no additional inference latency |
| con-dev-02 | Agreed | Abstract says LoRA substantially underperforms |
| sup-test-02 | Agreed | Trained once, integrates with any |
| sup-test-04 | Agreed | Comparable performance, lower communication costs |
| sup-test-05 | Agreed | Necessity of curated data stated |
| par-test-01 | Agreed | Cost stated; answer accuracy absent |
| par-test-03 | Agreed | Single-GPU serving stated; throughput absent |
| not-test-01 | Agreed | Clip length is never mentioned |
| not-test-02 | Agreed | Video owners' permission never mentioned |
| not-test-04 | Agreed | This error type never mentioned |
| con-test-01 | Agreed | Abstract: no model-specific tuning required |
| con-test-03 | Agreed | Abstract says it outperforms them |
